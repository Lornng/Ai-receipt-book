from fastapi import FastAPI, HTTPException # type: ignore
from pydantic import BaseModel, HttpUrl # type: ignore
from typing import Optional
import datetime
import logging

# Configure basic logging for debugging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI()

class ExtractRequest(BaseModel):
    file_url: HttpUrl # Strict URL validation baked into Pydantic

class ExtractResponse(BaseModel):
    vendor: str
    date: str
    amount: float
    category_keyword: Optional[str] = None
    gst_rrm_flag: bool = False

@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.post("/extract", response_model=ExtractResponse)
async def extract_receipt_data(request: ExtractRequest):
    """
    Mock implementation of OCR and LLM extraction.
    In a real scenario, we would download request.file_url, process the image/PDF with OCR, 
    and send the text to an LLM to extract structured JSON.
    """
    try:
        logger.info(f"Received extraction request for URL: {request.file_url}")
        
        # MOCK DATA RETURN
        return ExtractResponse.model_validate({
            "vendor": "TNB (Mock Extraction)",
            "date": datetime.date.today().isoformat(),
            "amount": 125.50,
            "category_keyword": "Utilities",
            "gst_rrm_flag": False
        })
    except Exception as e:
        logger.error(f"Failed to process receipt extraction: {str(e)}")
        raise HTTPException(status_code=500, detail="Internal AI Processing Error")
