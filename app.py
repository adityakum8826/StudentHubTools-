import os
import shutil
import webview
import json
from flask import Flask, render_template

# Import your Universal Converter API
from api.converter_api import converter_bp

app = Flask(__name__)
app.config['UPLOAD_FOLDER'] = os.path.join(os.getcwd(), 'uploads')
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024

# Ensure upload directory exists for the converter
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

# Register the converter routes
app.register_blueprint(converter_bp)


class Api:
    def save_file(self, temp_filename):
        """Allows Python to trigger the native Windows 'Save As' dialog"""
        from webview import FileDialog
        save_path = webview.windows[0].create_file_dialog(
            dialog_type=FileDialog.SAVE,
            directory=os.path.expanduser("~"),
            save_filename=temp_filename
        )
        if save_path:
            if isinstance(save_path, tuple): save_path = save_path[0]
            shutil.copy(os.path.join(app.config['UPLOAD_FOLDER'], temp_filename), save_path)
            return True
        return False

    def save_data(self, data_json):
        """Saves application state directly to hard disk file"""
        try:
            with open('app_data.json', 'w', encoding='utf-8') as f:
                f.write(data_json)
            return True
        except Exception as e:
            print("Disk write error:", e)
            return False

    def load_data(self):
        """Loads application state from hard disk file"""
        try:
            if os.path.exists('app_data.json'):
                with open('app_data.json', 'r', encoding='utf-8') as f:
                    return f.read()
            return "{}"
        except Exception as e:
            print("Disk read error:", e)
            return "{}"


@app.route('/')
def index():
    return render_template('index.html')


if __name__ == '__main__':
    api = Api()

    # Launch standard native desktop window container
    window = webview.create_window(
        'Student Hub AI',
        url=app,
        js_api=api,
        width=1366,
        height=768,
        resizable=True,
        text_select=False
    )

    # Run the window application container using standard port configuration
    webview.start(http_port=54321)