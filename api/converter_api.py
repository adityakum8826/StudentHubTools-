import os
from flask import Blueprint, request, jsonify, current_app
from werkzeug.utils import secure_filename
from converters.core import (
    convert_image, convert_document, convert_data,
    convert_audio, convert_office, process_ai_document, process_ocr_scan
)

# Create the Blueprint
converter_bp = Blueprint('converter', __name__)

EXTENSION_MAP = {
    '.png': 'image', '.jpg': 'image', '.jpeg': 'image', '.webp': 'image', '.bmp': 'image', '.psd': 'image', '.svg': 'image',
    '.pdf': 'document', '.txt': 'document',
    '.csv': 'data', '.xlsx': 'data', '.xls': 'data', '.json': 'data', '.xml': 'data', '.parquet': 'data',
    '.mp3': 'audio', '.wav': 'audio', '.ogg': 'audio', '.flac': 'audio',
    '.docx': 'office', '.doc': 'office', '.rtf': 'office', '.odt': 'office',
    '.pptx': 'office', '.ppt': 'office', '.odp': 'office', '.ods': 'office'
}

@converter_bp.route('/convert', methods=['POST'])
def convert_file():
    if 'file' not in request.files: return jsonify({'error': 'No file uploaded'}), 400
    file = request.files['file']
    if file.filename == '': return jsonify({'error': 'No file selected'}), 400

    output_format = request.form.get('target_format')
    force_ai = request.form.get('force_ai') == 'true'
    force_ocr = request.form.get('force_ocr') == 'true'

    ext = os.path.splitext(file.filename)[1].lower()
    if force_ai: engine = 'ai_brain'
    elif force_ocr: engine = 'ocr_scanner'
    else: engine = EXTENSION_MAP.get(ext)

    if not engine: return jsonify({'error': f'Unsupported file type: {ext}'}), 400

    filename = secure_filename(file.filename)
    input_path = os.path.join(current_app.config['UPLOAD_FOLDER'], filename)
    file.save(input_path)

    # Tool Parameters
    sanitize_data = request.form.get('sanitize') == 'true'
    watermark_text = request.form.get('watermark_text') or ""
    pdf_password = request.form.get('pdf_password') or ""
    apply_mastering = request.form.get('master_audio') == 'true'
    audio_quality = request.form.get('audio_quality') or '192k'
    image_quality = request.form.get('image_quality') or 'high'
    image_filter = request.form.get('image_filter') or 'none'
    remove_metadata = request.form.get('remove_metadata') == 'true'
    target_width = request.form.get('target_width')
    target_height = request.form.get('target_height')
    crop_ratio = request.form.get('crop_ratio')
    rotation = request.form.get('rotation') or 0
    flip = request.form.get('flip') or 'none'
    ai_mode = request.form.get('ai_mode') or 'summary'
    target_language = request.form.get('target_language') or 'none'

    try:
        if engine == 'image': output_path = convert_image(input_path, output_format, image_quality, image_filter, remove_metadata, target_width, target_height, crop_ratio, rotation, flip)
        elif engine == 'document': output_path = convert_document(input_path, output_format, False, watermark_text, pdf_password, remove_metadata, repair_visibility=True)
        elif engine == 'data': output_path = convert_data(input_path, output_format, False, sanitize_data)
        elif engine == 'audio': output_path = convert_audio(input_path, output_format, apply_mastering, audio_quality)
        elif engine == 'office':
            app_type = "word" if ext in ['.doc', '.docx', '.rtf', '.odt', '.txt'] else "excel" if ext in ['.xls', '.xlsx', '.csv', '.ods'] else "powerpoint" if ext in ['.ppt', '.pptx', '.odp'] else None
            output_path = convert_office(input_path, output_format, app_type)
        elif engine == 'ai_brain': output_path = process_ai_document(input_path, current_app.config['UPLOAD_FOLDER'], ai_mode)
        elif engine == 'ocr_scanner': output_path = process_ocr_scan(input_path, output_format, target_language)
        else: return jsonify({'error': 'Invalid engine routed'}), 500

        return jsonify({'success': True, 'filename': os.path.basename(output_path)})
    except Exception as e:
        return jsonify({'error': str(e)}), 500