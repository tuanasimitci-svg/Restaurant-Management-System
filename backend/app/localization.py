"""UI-only localization. Does not modify stored money, names or database records."""
import json
from pathlib import Path
from flask import request
CATALOG=json.loads((Path(__file__).parent/'translations.json').read_text(encoding='utf-8'))
def register_localization(app):
    @app.context_processor
    def ui_labels():
        lang=request.cookies.get('turquoise_language','en')
        lang=lang if lang in ('en','tr') else 'en'
        def tr(value):
            return CATALOG.get(value,value) if lang=='tr' else value
        return dict(tr=tr,ui_language=lang)
