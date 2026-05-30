import os
import io
import shutil
import pandas as pd
from PIL import Image, ImageEnhance, ImageFilter, ImageOps
from psd_tools import PSDImage
from pydub import AudioSegment
from pydub.effects import normalize
from PyPDF2 import PdfReader, PdfWriter
from reportlab.pdfgen import canvas
from pdf2docx import Converter as PDFConverter

# Offline / Local AI Libraries
import easyocr
from deep_translator import GoogleTranslator
from sumy.parsers.plaintext import PlaintextParser
from sumy.nlp.tokenizers import Tokenizer
from sumy.summarizers.lsa import LsaSummarizer
import nltk

try:
    nltk.data.find('tokenizers/punkt')
except LookupError:
    nltk.download('punkt', quiet=True)

try:
    import pythoncom
    import win32com.client
    from docx2pdf import convert as docx_to_pdf
except ImportError:
    pythoncom = None
    docx_to_pdf = None

try:
    from docx import Document
    from docx.shared import RGBColor
    from docx.enum.text import WD_COLOR_INDEX
except ImportError:
    Document = None

print("Loading Local OCR Model (This may take a moment on startup)...")
ocr_reader = easyocr.Reader(['en'])


def _get_paths(input_path, output_format):
    ext = os.path.splitext(input_path)[1].lower()
    base_name = os.path.splitext(os.path.basename(input_path))[0]
    output_dir = os.path.dirname(input_path)
    output_ext = output_format.lower()
    if output_ext == 'jpeg': output_ext = 'jpg'
    output_path = os.path.abspath(os.path.join(output_dir, f"{base_name}_converted.{output_ext}"))
    return ext, base_name, output_dir, output_ext, output_path


def convert_image(input_path, output_format, quality_preset="high", image_filter="none",
                  remove_metadata=False, target_width=None, target_height=None,
                  crop_ratio=None, rotation=0, flip="none"):
    ext, _, _, output_ext, output_path = _get_paths(input_path, output_format)

    if ext == '.psd':
        psd = PSDImage.open(input_path)
        img = psd.composite()
    else:
        img = Image.open(input_path)

    if remove_metadata and ext != '.psd':
        data = list(img.getdata())
        img_clean = Image.new(img.mode, img.size)
        img_clean.putdata(data)
        img = img_clean

    if rotation: img = img.rotate(-int(rotation), expand=True)
    if flip == "horizontal":
        img = ImageOps.mirror(img)
    elif flip == "vertical":
        img = ImageOps.flip(img)

    if crop_ratio and crop_ratio != "none":
        w_ratio, h_ratio = map(int, crop_ratio.split(':'))
        target_aspect = w_ratio / h_ratio
        current_aspect = img.width / img.height

        if current_aspect > target_aspect:
            new_width = int(target_aspect * img.height)
            offset = (img.width - new_width) / 2
            img = img.crop((offset, 0, img.width - offset, img.height))
        elif current_aspect < target_aspect:
            new_height = int(img.width / target_aspect)
            offset = (img.height - new_height) / 2
            img = img.crop((0, offset, img.width, img.height - offset))

    if target_width or target_height:
        new_w = int(target_width) if target_width else int(img.width * (int(target_height) / img.height))
        new_h = int(target_height) if target_height else int(img.height * (int(target_width) / img.width))
        img = img.resize((new_w, new_h), Image.Resampling.LANCZOS)

    if image_filter == "grayscale":
        img = img.convert("L")
    elif image_filter == "blur":
        img = img.filter(ImageFilter.GaussianBlur(radius=4))
    elif image_filter == "enhance":
        img = ImageEnhance.Color(img).enhance(1.4)
        img = ImageEnhance.Contrast(img).enhance(1.15)

    if img.mode in ("RGBA", "P") and output_format.upper() == "JPEG":
        background = Image.new("RGB", img.size, (255, 255, 255))
        background.paste(img, mask=img.split()[3]) if img.mode == "RGBA" else background.paste(img)
        img = background

    save_kwargs = {'format': output_format.upper()}
    if output_format.upper() in ['JPEG', 'WEBP']:
        if quality_preset == "low":
            save_kwargs.update({'quality': 40, 'optimize': True})
        elif quality_preset == "medium":
            save_kwargs.update({'quality': 75, 'optimize': True})
        else:
            save_kwargs['quality'] = 100
            if output_format.upper() == 'WEBP': save_kwargs['lossless'] = True

    img.save(output_path, **save_kwargs)
    return output_path


def repair_document_visibility(filepath):
    if Document is None: return
    doc = Document(filepath)
    black = RGBColor(0, 0, 0)
    for paragraph in doc.paragraphs:
        for run in paragraph.runs:
            run.font.name = 'Arial'
            if run.font.color and run.font.color.rgb == RGBColor(255, 255, 255):
                run.font.color.rgb = black
            run.font.highlight_color = WD_COLOR_INDEX.AUTO
    doc.save(filepath)


def _apply_pdf_security(pdf_path, watermark_text, password, remove_metadata):
    reader = PdfReader(pdf_path)
    writer = PdfWriter()
    for page in reader.pages:
        if watermark_text:
            page_width, page_height = float(page.mediabox.width), float(page.mediabox.height)
            packet = io.BytesIO()
            can = canvas.Canvas(packet, pagesize=(page_width, page_height))
            can.setFont("Helvetica-Bold", 60)
            can.setFillColorRGB(0.5, 0.5, 0.5, alpha=0.15)
            can.translate(page_width / 2, page_height / 2)
            can.rotate(45)
            can.drawCentredString(0, 0, watermark_text)
            can.save()
            packet.seek(0)
            page.merge_page(PdfReader(packet).pages[0])
        writer.add_page(page)

    writer.add_metadata({}) if remove_metadata else writer.add_metadata(reader.metadata)
    if password: writer.encrypt(password)
    with open(pdf_path, "wb") as f:
        writer.write(f)


def convert_document(input_path, output_format, use_ai=False, watermark_text="", pdf_password="", remove_metadata=False,
                     repair_visibility=True):
    ext, _, _, _, output_path = _get_paths(input_path, output_format)

    if output_format == "DOCX":
        if ext == ".pdf":
            cv = PDFConverter(input_path)
            cv.convert(output_path, start=0, end=None)
            cv.close()
            if repair_visibility: repair_document_visibility(output_path)
        elif ext == ".docx":
            shutil.copy(input_path, output_path)
            if repair_visibility: repair_document_visibility(output_path)
        else:
            raise ValueError(f"Cannot convert {ext.upper()} to DOCX.")
        return output_path

    elif output_format == "PDF":
        if ext == ".docx":
            if docx_to_pdf is None: raise Exception("Missing pywin32 for DOCX->PDF.")
            pythoncom.CoInitialize()
            try:
                docx_to_pdf(input_path, output_path)
            finally:
                pythoncom.CoUninitialize()
        elif ext == ".pdf":
            shutil.copy(input_path, output_path)
        else:
            raise ValueError(f"Cannot convert {ext.upper()} to PDF.")

        if watermark_text or pdf_password or remove_metadata:
            _apply_pdf_security(output_path, watermark_text, pdf_password, remove_metadata)
        return output_path

    elif output_format == "TXT":
        extracted_text = ""
        if ext == ".pdf":
            for page in PdfReader(input_path).pages:
                text = page.extract_text()
                if text: extracted_text += text + "\n\n"
        elif ext == ".docx":
            if Document is None: raise Exception("Missing python-docx.")
            extracted_text = "\n".join([p.text for p in Document(input_path).paragraphs])
        else:
            raise ValueError(f"Cannot extract text from {ext.upper()}.")

        with open(output_path, "w", encoding="utf-8") as f:
            f.write(extracted_text)
        return output_path
    raise ValueError(f"Unsupported document format: {output_format}")


def convert_data(input_path, output_format, use_ai=False, sanitize_data=False):
    ext, base_name, _, _, output_path = _get_paths(input_path, output_format)
    loaders = {".csv": pd.read_csv, ".xlsx": pd.read_excel, ".xls": pd.read_excel, ".json": pd.read_json,
               ".xml": pd.read_xml, ".parquet": pd.read_parquet}
    if ext not in loaders: raise ValueError(f"Unsupported input format: {ext.upper()}")

    df = loaders[ext](input_path)

    if sanitize_data:
        df.dropna(how='all', inplace=True)
        df.dropna(axis=1, how='all', inplace=True)
        df.columns = df.columns.str.strip()
        df.drop_duplicates(inplace=True)
        df.fillna("", inplace=True)

    if output_format == "CSV":
        df.to_csv(output_path, index=False)
    elif output_format == "XLSX":
        df.to_excel(output_path, index=False)
    elif output_format == "JSON":
        df.to_json(output_path, orient="records", indent=4)
    elif output_format == "PARQUET":
        df.to_parquet(output_path, index=False)
    elif output_format == "HTML":
        html_table = df.to_html(index=False, classes='nexus-table', border=0)
        html_content = f"<html><head><style>body {{ font-family: sans-serif; background: #0f172a; color: #e2e8f0; padding: 40px; }} .nexus-table {{ width: 100%; border-collapse: collapse; text-align: left; }} .nexus-table th {{ background: #2563eb; color: white; padding: 14px; }} .nexus-table td {{ padding: 12px; border-bottom: 1px solid #334155; }}</style></head><body><h1>Report: {base_name}</h1>{html_table}</body></html>"
        with open(output_path, 'w', encoding='utf-8') as f:
            f.write(html_content)
    else:
        raise ValueError("Unsupported format.")
    return output_path


def convert_audio(input_path, output_format, apply_mastering=False, bitrate="192k"):
    ext, _, _, output_ext, output_path = _get_paths(input_path, output_format)
    try:
        loaders = {'.mp3': AudioSegment.from_mp3, '.wav': AudioSegment.from_wav, '.ogg': AudioSegment.from_ogg}
        audio = loaders.get(ext, AudioSegment.from_file)(input_path)
    except Exception as e:
        raise ValueError(f"Failed to load audio: {str(e)}")

    if apply_mastering:
        audio = normalize(audio)
        fade_duration = min(2000, len(audio) // 10)
        if fade_duration > 0: audio = audio.fade_in(fade_duration).fade_out(fade_duration)

    export_kwargs = {'format': output_ext}
    if output_ext in ['mp3', 'ogg']: export_kwargs['bitrate'] = bitrate
    audio.export(output_path, **export_kwargs)
    return output_path


def convert_office(input_path, output_format, app_type):
    _, _, _, _, output_path = _get_paths(input_path, output_format)
    OFFICE_FORMATS = {
        'word': {'DOCX': 16, 'DOC': 0, 'PDF': 17, 'TXT': 2, 'ODT': 23},
        'excel': {'XLSX': 51, 'XLS': 56, 'CSV': 6, 'PDF': 57, 'ODS': 60},
        'powerpoint': {'PPTX': 11, 'PPT': 1, 'PDF': 32, 'ODP': 43}
    }

    if output_format.upper() not in OFFICE_FORMATS[app_type]:
        raise Exception(
            f"The {app_type.upper()} engine cannot export to {output_format.upper()}. \n\nTry converting to PDF first.")
    if pythoncom is None: raise Exception("pywin32 required.")

    pythoncom.CoInitialize()
    try:
        input_abs = os.path.abspath(input_path)
        if app_type == "word":
            app = win32com.client.DispatchEx("Word.Application")
            app.Visible = False
            doc = app.Documents.Open(input_abs)
            doc.SaveAs(output_path, FileFormat=OFFICE_FORMATS['word'][output_format.upper()])
            doc.Close()
            app.Quit()
        elif app_type == "excel":
            app = win32com.client.DispatchEx("Excel.Application")
            app.Visible, app.DisplayAlerts = False, False
            wb = app.Workbooks.Open(input_abs)
            wb.SaveAs(output_path, FileFormat=OFFICE_FORMATS['excel'][output_format.upper()])
            wb.Close()
            app.Quit()
        elif app_type == "powerpoint":
            app = win32com.client.DispatchEx("PowerPoint.Application")
            presentation = app.Presentations.Open(input_abs, WithWindow=False)
            presentation.SaveAs(output_path, OFFICE_FORMATS['powerpoint'][output_format.upper()])
            presentation.Close()
            app.Quit()
    except Exception as e:
        raise Exception(f"MS Office Error: {str(e)}")
    finally:
        pythoncom.CoUninitialize()
    return output_path


def process_ai_document(input_path, output_dir, mode="summary"):
    ext, base_name, _, _, _ = _get_paths(input_path, "md")
    text = ""
    if ext == ".pdf":
        for page in PdfReader(input_path).pages:
            if extracted := page.extract_text(): text += extracted + "\n"
    elif ext == ".txt":
        with open(input_path, 'r', encoding='utf-8') as f:
            text = f.read()
    elif ext == ".docx":
        if Document: text = "\n".join([p.text for p in Document(input_path).paragraphs])

    if not text.strip(): raise ValueError("Could not extract any readable text.")

    parser = PlaintextParser.from_string(text, Tokenizer("english"))
    summarizer = LsaSummarizer()

    if mode == "summary":
        summary = summarizer(parser.document, sentences_count=10)
        output_text = "### Key Executive Summary\n\n" + "\n\n".join(str(s) for s in summary)
    elif mode == "brief":
        summary = summarizer(parser.document, sentences_count=3)
        output_text = "### TL;DR (Too Long; Didn't Read)\n\n" + "\n\n".join(str(s) for s in summary)
    else:
        output_text = text

    output_path = os.path.join(output_dir, f"{base_name}_Insights.md")
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(f"# NEXUS Offline Insights: {base_name}\n\n{output_text}")
    return output_path


def process_ocr_scan(input_path, output_format, target_language="none"):
    ext, base_name, output_dir, output_ext, output_path = _get_paths(input_path, output_format)
    try:
        results = ocr_reader.readtext(input_path, detail=0)
        extracted_text = "\n".join(results)
    except Exception as e:
        raise Exception(f"Local OCR Engine Error: {str(e)}")

    if not extracted_text: raise ValueError("No readable text detected in this image.")

    if target_language and target_language != "none":
        try:
            translator = GoogleTranslator(source='auto', target=target_language)
            chunks = [extracted_text[i:i + 4999] for i in range(0, len(extracted_text), 4999)]
            extracted_text = "".join([translator.translate(chunk) for chunk in chunks])
        except Exception as e:
            raise Exception(f"Translation Error (Check internet): {str(e)}")

    if output_format == "TXT":
        with open(output_path, "w", encoding="utf-8") as f: f.write(extracted_text)
        return output_path

    if Document is None: raise Exception("python-docx missing.")
    doc = Document()
    for line in extracted_text.split('\n'): doc.add_paragraph(line)

    if output_format == "DOCX":
        doc.save(output_path)
        return output_path

    elif output_format == "PDF":
        temp_docx = os.path.join(output_dir, f"{base_name}_temp_ocr.docx")
        doc.save(temp_docx)
        try:
            pdf_path = convert_office(temp_docx, "PDF", "word")
            if os.path.exists(output_path): os.remove(output_path)
            os.rename(pdf_path, output_path)
        finally:
            if os.path.exists(temp_docx): os.remove(temp_docx)
        return output_path

    raise ValueError("Unsupported OCR output format.")