"""OCR adapter using optional Tesseract executable; returns region references."""
from pathlib import Path

def ocr_image(path: Path, filename: str):
    try: import pytesseract
    except ImportError as exc: raise RuntimeError('OCR requires optional pytesseract and the Tesseract executable') from exc
    from PIL import Image
    data = pytesseract.image_to_data(Image.open(path), output_type=pytesseract.Output.DICT)
    refs=[]; words=[]
    for i, raw in enumerate(data['text']):
        word=raw.strip()
        if not word: continue
        conf=float(data['conf'][i]); box={k:int(data[k][i]) for k in ('left','top','width','height')}
        refs.append({'source':filename,'region':box,'text':word,'extraction_confidence':max(0,conf)/100})
        words.append(word)
    return ' '.join(words), refs
