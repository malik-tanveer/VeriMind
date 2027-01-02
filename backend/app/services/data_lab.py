"""Real dataset profiling, cleaning, versioning, sanitized export, and scikit-learn ML training."""
from __future__ import annotations

import io
import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.compose import ColumnTransformer
from sklearn.decomposition import PCA
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.impute import KNNImputer, SimpleImputer
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
    silhouette_score,
)
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.models import CleaningStep, DatasetVersion, Document, MLRun
from app.core.security import sanitize_csv_cell

TABULAR_EXTENSIONS = {".csv", ".xlsx", ".xls"}


def _safe_json_value(val: Any) -> Any:
    if val is None:
        return None
    if isinstance(val, (np.integer,)):
        return int(val)
    if isinstance(val, (np.floating,)):
        f = float(val)
        return None if (np.isnan(f) or np.isinf(f)) else round(f, 4)
    if isinstance(val, (np.bool_,)):
        return bool(val)
    if isinstance(val, float) and (np.isnan(val) or np.isinf(val)):
        return None
    if pd.isna(val):
        return None
    return val


def load_dataframe(path: Path) -> pd.DataFrame:
    ext = path.suffix.lower()
    if ext == ".csv":
        return pd.read_csv(path)
    if ext == ".xlsx":
        return pd.read_excel(path, engine="openpyxl")
    if ext == ".xls":
        return pd.read_excel(path, engine="xlrd")
    raise ValueError(f"Unsupported tabular format: {ext}")


def get_active_dataset_path(db: Session, doc: Document) -> tuple[Path, int]:
    """Return (path, version_num) for latest cleaned version or original upload."""
    latest = db.scalar(
        select(DatasetVersion)
        .where(DatasetVersion.document_id == doc.id)
        .order_by(desc(DatasetVersion.version_num))
        .limit(1)
    )
    if latest and Path(latest.storage_path).is_file():
        return Path(latest.storage_path), latest.version_num
    return Path(doc.storage_path), 0


def compute_quality_score(df: pd.DataFrame) -> float:
    """Completeness + row-uniqueness score on 0-100 scale computed from actual dataframe."""
    if df.empty or df.shape[1] == 0:
        return 0.0
    total_cells = df.shape[0] * df.shape[1]
    completeness = 1.0 - (float(df.isna().sum().sum()) / max(1, total_cells))
    uniqueness = 1.0 - (float(df.duplicated().sum()) / max(1, len(df)))
    return round((0.7 * completeness + 0.3 * uniqueness) * 100.0, 2)


def get_dataset_preview(
    df: pd.DataFrame,
    *,
    version_num: int = 0,
    limit: int = 50,
    offset: int = 0,
) -> dict[str, Any]:
    rows_total, cols_total = int(df.shape[0]), int(df.shape[1])
    missing_map = {str(k): int(v) for k, v in df.isna().sum().items()}
    total_missing = int(sum(missing_map.values()))
    duplicates = int(df.duplicated().sum())

    columns_meta: list[dict[str, Any]] = []
    for col in df.columns:
        series = df[col]
        is_num = bool(pd.api.types.is_numeric_dtype(series))
        col_info: dict[str, Any] = {
            "name": str(col),
            "dtype": str(series.dtype),
            "is_numeric": is_num,
            "missing": int(series.isna().sum()),
            "missing_pct": round(float(series.isna().mean() * 100.0), 2) if rows_total else 0.0,
            "unique": int(series.nunique(dropna=True)),
        }
        if is_num and series.notna().any():
            col_info.update({
                "mean": _safe_json_value(series.mean()),
                "median": _safe_json_value(series.median()),
                "std": _safe_json_value(series.std()) if series.notna().sum() > 1 else 0.0,
                "min": _safe_json_value(series.min()),
                "max": _safe_json_value(series.max()),
            })
        else:
            vc = series.dropna().astype(str).value_counts().head(1)
            if len(vc):
                col_info["top_value"] = str(vc.index[0])
                col_info["top_count"] = int(vc.iloc[0])
        columns_meta.append(col_info)

    numeric_cols = [str(c) for c in df.select_dtypes(include="number").columns]
    correlation: list[dict[str, Any]] = []
    if len(numeric_cols) >= 2:
        corr_df = df[numeric_cols].corr().fillna(0.0)
        for r_col in numeric_cols:
            row_obj: dict[str, Any] = {"column": r_col}
            for c_col in numeric_cols:
                row_obj[c_col] = _safe_json_value(corr_df.loc[r_col, c_col])
            correlation.append(row_obj)

    sliced = df.iloc[offset : offset + limit]
    preview_rows: list[dict[str, Any]] = []
    for _, row in sliced.iterrows():
        preview_rows.append({str(k): _safe_json_value(v) for k, v in row.items()})

    memory_kb = round(float(df.memory_usage(deep=True).sum()) / 1024.0, 2)
    return {
        "version_num": version_num,
        "rows": rows_total,
        "columns": cols_total,
        "duplicates": duplicates,
        "total_missing": total_missing,
        "quality_score": compute_quality_score(df),
        "memory_kb": memory_kb,
        "numeric_columns": numeric_cols,
        "columns_meta": columns_meta,
        "missing_by_column": [
            {"column": k, "missing": v} for k, v in missing_map.items()
        ],
        "correlation": correlation,
        "preview_rows": preview_rows,
        "offset": offset,
        "limit": limit,
    }


def apply_cleaning_step(
    db: Session,
    doc: Document,
    derived_root: Path,
    operation: str,
    params: dict[str, Any],
) -> dict[str, Any]:
    src_path, cur_version = get_active_dataset_path(db, doc)
    df = load_dataframe(src_path)
    before_rows, before_cols = df.shape
    affected_cols: list[str] = []
    summary = ""

    op = operation.strip().lower()
    if op == "drop_duplicates":
        df = df.drop_duplicates().reset_index(drop=True)
        dropped = before_rows - df.shape[0]
        summary = f"Removed {dropped} duplicate row(s)."
    elif op == "drop_columns":
        cols = [c for c in (params.get("columns") or []) if c in df.columns]
        if not cols:
            raise ValueError("Select at least one valid column to drop.")
        df = df.drop(columns=cols)
        affected_cols = cols
        summary = f"Dropped {len(cols)} column(s): {', '.join(cols)}."
    elif op == "strip_whitespace":
        target_cols = [
            c for c in (params.get("columns") or list(df.select_dtypes(include="object").columns))
            if c in df.columns
        ]
        for col in target_cols:
            if df[col].dtype == object:
                df[col] = df[col].apply(lambda x: x.strip() if isinstance(x, str) else x)
        affected_cols = target_cols
        summary = f"Trimmed whitespace across {len(target_cols)} text column(s)."
    elif op == "fill_missing":
        strategy = str(params.get("strategy") or "median").lower()
        requested = params.get("columns") or list(df.columns)
        target_cols = [c for c in requested if c in df.columns and df[c].isna().any()]
        if not target_cols:
            raise ValueError("No columns with missing values match your selection.")
        affected_cols = target_cols
        if strategy == "knn":
            num_cols = [c for c in target_cols if pd.api.types.is_numeric_dtype(df[c])]
            if not num_cols:
                raise ValueError("KNN imputation requires at least one numeric column with missing values.")
            imputer = KNNImputer(n_neighbors=min(3, max(1, len(df) - 1)))
            df[num_cols] = imputer.fit_transform(df[num_cols])
            affected_cols = num_cols
            summary = f"Imputed numeric missing values using KNN on {', '.join(num_cols)}."
        elif strategy in {"mean", "median"}:
            num_cols = [c for c in target_cols if pd.api.types.is_numeric_dtype(df[c])]
            if not num_cols:
                raise ValueError(f"{strategy.title()} imputation requires numeric columns.")
            for col in num_cols:
                fill_val = df[col].mean() if strategy == "mean" else df[col].median()
                df[col] = df[col].fillna(fill_val)
            affected_cols = num_cols
            summary = f"Filled missing values with {strategy} on {', '.join(num_cols)}."
        elif strategy == "mode":
            for col in target_cols:
                modes = df[col].mode(dropna=True)
                if len(modes):
                    df[col] = df[col].fillna(modes.iloc[0])
            summary = f"Filled missing values with mode on {', '.join(target_cols)}."
        elif strategy == "constant":
            fill_val = params.get("value", "")
            for col in target_cols:
                df[col] = df[col].fillna(fill_val)
            summary = f"Filled missing values with '{fill_val}' on {', '.join(target_cols)}."
        else:
            raise ValueError(f"Unsupported fill strategy: {strategy}")
    else:
        raise ValueError(f"Unsupported cleaning operation: {operation}")

    new_version = cur_version + 1
    out_dir = (derived_root / doc.workspace_id / doc.id).resolve()
    if derived_root.resolve() not in out_dir.parents:
        raise ValueError("Invalid derived storage path.")
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"v{new_version}.csv"
    df.to_csv(out_path, index=False)

    q_score = compute_quality_score(df)
    version = DatasetVersion(
        document_id=doc.id,
        version_num=new_version,
        storage_path=str(out_path),
        row_count=int(df.shape[0]),
        col_count=int(df.shape[1]),
        quality_score=q_score,
    )
    db.add(version)
    db.flush()

    step = CleaningStep(
        document_id=doc.id,
        version_id=version.id,
        operation=op,
        params_json=json.dumps(params),
        affected_rows=abs(before_rows - df.shape[0]),
        affected_cols=json.dumps(affected_cols),
        summary=summary,
    )
    db.add(step)
    db.commit()
    db.refresh(version)
    db.refresh(step)

    return {
        "version": {
            "id": version.id,
            "version_num": version.version_num,
            "rows": version.row_count,
            "columns": version.col_count,
            "quality_score": version.quality_score,
            "created_at": version.created_at.isoformat() if version.created_at else None,
        },
        "step": {
            "id": step.id,
            "operation": step.operation,
            "summary": step.summary,
            "affected_rows": step.affected_rows,
            "affected_cols": affected_cols,
            "applied_at": step.applied_at.isoformat() if step.applied_at else None,
        },
        "preview": get_dataset_preview(df, version_num=new_version),
    }


def export_sanitized_csv(df: pd.DataFrame) -> bytes:
    safe_df = df.copy()
    for col in safe_df.columns:
        if safe_df[col].dtype == object:
            safe_df[col] = safe_df[col].map(sanitize_csv_cell)
    buf = io.StringIO()
    safe_df.to_csv(buf, index=False)
    return buf.getvalue().encode("utf-8")


def train_sklearn_model(
    db: Session,
    doc: Document,
    *,
    task_type: str,
    algorithm: str,
    target_col: str | None,
    feature_cols: list[str],
    test_size: float = 0.25,
    n_clusters: int = 3,
) -> dict[str, Any]:
    src_path, _ = get_active_dataset_path(db, doc)
    df = load_dataframe(src_path)

    valid_features = [c for c in feature_cols if c in df.columns and c != target_col]
    if not valid_features:
        raise ValueError("Select at least one valid feature column.")
    if len(df) < 8:
        raise ValueError("Dataset needs at least 8 rows to train and evaluate a model.")

    task = task_type.lower()
    algo = algorithm.lower()

    if task == "clustering":
        num_features = [c for c in valid_features if pd.api.types.is_numeric_dtype(df[c])]
        if not num_features:
            raise ValueError("Clustering requires at least one numeric feature column.")
        X = df[num_features].copy()
        k = max(2, min(n_clusters, len(X) - 1))
        pipe = Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
            ("model", KMeans(n_clusters=k, n_init=10, random_state=42)),
        ])
        labels = pipe.fit_predict(X)
        transformed = pipe[:-1].transform(X)
        sil = None
        if len(set(labels)) > 1 and len(set(labels)) < len(X):
            sil = round(float(silhouette_score(transformed, labels)), 4)

        if transformed.shape[1] >= 2:
            coords = PCA(n_components=2, random_state=42).fit_transform(transformed)
        else:
            coords = np.column_stack([transformed[:, 0], np.zeros(len(transformed))])

        counts = {f"Cluster {int(c)}": int(n) for c, n in zip(*np.unique(labels, return_counts=True))}
        points = [
            {"x": round(float(coords[i, 0]), 4), "y": round(float(coords[i, 1]), 4), "cluster": int(labels[i])}
            for i in range(min(250, len(coords)))
        ]
        metrics = {
            "silhouette_score": sil,
            "inertia": round(float(pipe.named_steps["model"].inertia_), 4),
            "n_clusters": k,
            "cluster_counts": counts,
            "points_2d": points,
        }
        artifacts = {"feature_cols": num_features}
    else:
        if not target_col or target_col not in df.columns:
            raise ValueError("Select a valid target column.")
        clean_df = df.dropna(subset=[target_col]).copy()
        if len(clean_df) < 8:
            raise ValueError("At least 8 non-null target rows are required for supervised training.")

        X = clean_df[valid_features]
        y = clean_df[target_col]

        num_cols = [c for c in valid_features if pd.api.types.is_numeric_dtype(X[c])]
        cat_cols = [c for c in valid_features if c not in num_cols]
        transformers = []
        if num_cols:
            transformers.append(("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler())]), num_cols))
        if cat_cols:
            transformers.append(("cat", Pipeline([("imp", SimpleImputer(strategy="most_frequent")), ("ohe", OneHotEncoder(handle_unknown="ignore"))]), cat_cols))
        pre = ColumnTransformer(transformers=transformers)

        if task == "classification":
            estimators = {
                "logistic_regression": LogisticRegression(max_iter=1000, random_state=42),
                "random_forest": RandomForestClassifier(n_estimators=100, random_state=42),
                "decision_tree": DecisionTreeClassifier(random_state=42),
                "knn": KNeighborsClassifier(n_neighbors=min(5, max(1, int(len(clean_df) * 0.5)))),
                "svm": SVC(probability=False, random_state=42),
            }
            if algo not in estimators:
                raise ValueError(f"Unsupported classification algorithm: {algo}")
            stratify = y if (y.nunique() >= 2 and y.value_counts().min() >= 2) else None
            X_train, X_test, y_train, y_test = train_test_split(
                X, y, test_size=min(0.4, max(0.15, test_size)), random_state=42, stratify=stratify
            )
            pipe = Pipeline([("pre", pre), ("model", estimators[algo])])
            pipe.fit(X_train, y_train)
            preds = pipe.predict(X_test)
            class_labels = [str(c) for c in sorted(set(y_train) | set(y_test))]
            cm = confusion_matrix(y_test, preds, labels=sorted(set(y_train) | set(y_test))).tolist()
            metrics = {
                "accuracy": round(float(accuracy_score(y_test, preds)), 4),
                "precision_weighted": round(float(precision_score(y_test, preds, average="weighted", zero_division=0)), 4),
                "recall_weighted": round(float(recall_score(y_test, preds, average="weighted", zero_division=0)), 4),
                "f1_weighted": round(float(f1_score(y_test, preds, average="weighted", zero_division=0)), 4),
                "confusion_matrix": cm,
                "labels": class_labels,
                "train_rows": int(len(X_train)),
                "test_rows": int(len(X_test)),
            }
        elif task == "regression":
            estimators = {
                "linear_regression": LinearRegression(),
                "random_forest": RandomForestRegressor(n_estimators=100, random_state=42),
                "decision_tree": DecisionTreeRegressor(random_state=42),
            }
            if algo not in estimators:
                raise ValueError(f"Unsupported regression algorithm: {algo}")
            if not pd.api.types.is_numeric_dtype(y):
                raise ValueError("Regression target column must be numeric.")
            X_train, X_test, y_train, y_test = train_test_split(
                X, y, test_size=min(0.4, max(0.15, test_size)), random_state=42
            )
            pipe = Pipeline([("pre", pre), ("model", estimators[algo])])
            pipe.fit(X_train, y_train)
            preds = pipe.predict(X_test)
            mse = float(mean_squared_error(y_test, preds))
            metrics = {
                "mae": round(float(mean_absolute_error(y_test, preds)), 4),
                "mse": round(mse, 4),
                "rmse": round(float(np.sqrt(mse)), 4),
                "r2": round(float(r2_score(y_test, preds)), 4) if len(y_test) > 1 else None,
                "train_rows": int(len(X_train)),
                "test_rows": int(len(X_test)),
                "actual_vs_predicted": [
                    {"index": i + 1, "actual": round(float(a), 4), "predicted": round(float(p), 4)}
                    for i, (a, p) in enumerate(list(zip(y_test.tolist(), preds.tolist()))[:40])
                ],
            }
        else:
            raise ValueError(f"Unsupported task_type: {task}")

        feat_imp: list[dict[str, Any]] = []
        est = pipe.named_steps["model"]
        if hasattr(est, "feature_importances_"):
            try:
                names = list(pipe.named_steps["pre"].get_feature_names_out())
                pairs = sorted(zip(names, est.feature_importances_), key=lambda x: x[1], reverse=True)[:12]
                feat_imp = [
                    {"feature": n.replace("num__", "").replace("cat__", ""), "importance": round(float(v), 4)}
                    for n, v in pairs
                ]
            except Exception:
                pass
        artifacts = {"feature_importances": feat_imp}

    run = MLRun(
        workspace_id=doc.workspace_id,
        document_id=doc.id,
        task_type=task,
        algorithm=algo,
        target_col=target_col,
        feature_cols_json=json.dumps(valid_features),
        params_json=json.dumps({"test_size": test_size, "n_clusters": n_clusters}),
        metrics_json=json.dumps(metrics),
        artifacts_json=json.dumps(artifacts),
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return serialize_ml_run(run)


def serialize_ml_run(run: MLRun) -> dict[str, Any]:
    return {
        "id": run.id,
        "workspace_id": run.workspace_id,
        "document_id": run.document_id,
        "task_type": run.task_type,
        "algorithm": run.algorithm,
        "target_col": run.target_col,
        "feature_cols": json.loads(run.feature_cols_json or "[]"),
        "params": json.loads(run.params_json or "{}"),
        "metrics": json.loads(run.metrics_json or "{}"),
        "artifacts": json.loads(run.artifacts_json or "{}"),
        "created_at": run.created_at.isoformat() if run.created_at else None,
    }
