from pathlib import Path
import pandas as pd

def extract_text(path: Path, filename: str):
    ext = path.suffix.lower(); out, refs = [], []
    if ext == '.pdf':
        try: import fitz
        except ImportError as exc: raise RuntimeError('PDF processing requires PyMuPDF; install backend requirements') from exc
        with fitz.open(path) as doc:
            for i, page in enumerate(doc):
                text = page.get_text().strip(); out.append(text)
                refs.append({'source': filename, 'page': i+1, 'text': text})
    elif ext == '.txt':
        text = path.read_text(encoding='utf-8', errors='replace'); out.append(text)
        refs = [{'source': filename, 'paragraph': i+1, 'text': line.strip()} for i, line in enumerate(text.splitlines()) if line.strip()]
    elif ext in {'.csv', '.xlsx'}:
        sheets = pd.read_excel(path, sheet_name=None) if ext == '.xlsx' else {'CSV': pd.read_csv(path)}
        for name, df in sheets.items():
            for ix, row in df.iterrows():
                text = ' | '.join(f'{k}: {v}' for k, v in row.items() if pd.notna(v)); out.append(text)
                refs.append({'source': filename, 'sheet': name, 'row': int(ix)+2, 'columns': list(df.columns), 'text': text})
    elif ext in {'.png', '.jpg', '.jpeg'}:
        from app.services.vision import ocr_image
        return ocr_image(path, filename)
    else: raise ValueError('Unsupported file type')
    return '\n'.join(out), refs
