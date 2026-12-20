"""Optional IMDb sample acquisition; requires `pip install datasets`. Review upstream dataset card/license before reuse. No download occurs in notebook execution."""
from pathlib import Path
try:
 from datasets import load_dataset
except ImportError as exc:
 raise SystemExit("Install optional dependency: pip install datasets") from exc
out=Path("datasets/external/imdb_sample.csv"); out.parent.mkdir(parents=True,exist_ok=True)
data=load_dataset("stanfordnlp/imdb",split="train[:500]")
data.to_csv(out)
print(f"Saved {len(data)} rows to {out}; review upstream licensing.")
