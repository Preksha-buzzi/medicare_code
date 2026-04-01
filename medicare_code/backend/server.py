from fastapi import FastAPI, APIRouter, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone
import bcrypt
import jwt
from passlib.context import CryptContext

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
JWT_SECRET = os.environ.get('JWT_SECRET', 'your-secret-key-change-in-production')
JWT_ALGORITHM = "HS256"

security = HTTPBearer()
app = FastAPI()
api_router = APIRouter(prefix="/api")

# --- MEDICAL KNOWLEDGE BASE (Simple Rule-Based AI) ---
MEDICAL_DATA = {
    "headache": {"meds": ["Paracetamol", "Ibuprofen", "Saridon"], "advice": "Rest in a dark room, stay hydrated, and try to sleep."},
    "fever": {"meds": ["Dolo 650", "Paracetamol", "Crocin"], "advice": "Drink plenty of fluids. Use a cool compress. Monitor temperature."},
    "cold": {"meds": ["Cetirizine", "Vicks Action 500", "Otrivin (Nasal Spray)"], "advice": "Steam inhalation twice a day. Drink warm water."},
    "cough": {"meds": ["Benadryl", "Ascoril", "Honitus"], "advice": "Salt water gargle. Avoid cold drinks."},
    "stomach pain": {"meds": ["Pudin Hara", "Digene", "Cyclopam"], "advice": "Avoid spicy food. Drink buttermilk or peppermint tea."},
    "acidity": {"meds": ["Eno", "Digene", "Omez"], "advice": "Avoid lying down immediately after eating. Eat smaller meals."},
    "diarrhea": {"meds": ["Electral (ORS)", "Imodium"], "advice": "Stay hydrated. Eat bananas, rice, applesauce, and toast (BRAT diet)."},
    "vomiting": {"meds": ["Ondem", "Domstal"], "advice": "Sip water slowly. Avoid solid food for a few hours."},
    "body pain": {"meds": ["Combiflam", "Volini (Gel)"], "advice": "Hot water bath and rest. Gentle stretching may help."}
}

# Models
class UserRegister(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: str
    name: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class MedicineCreate(BaseModel):
    name: str
    dosage: str
    frequency: str
    times: List[str]
    start_date: str
    end_date: Optional[str] = None
    notes: Optional[str] = None
    stock: int = 0
    daily_intake: int = 1
    expiry_date: Optional[str] = None
    food_timing: str = "After Food"

class Medicine(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    name: str
    dosage: str
    frequency: str
    times: List[str]
    start_date: str
    end_date: Optional[str] = None
    notes: Optional[str] = None
    stock: int = 0
    daily_intake: int = 1
    expiry_date: Optional[str] = None
    food_timing: str = "After Food"
    active: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class MedicineLogCreate(BaseModel):
    medicine_id: str
    medicine_name: str
    scheduled_time: str
    action: str
    snoozed_for: Optional[int] = None

class MedicineLog(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    medicine_id: str
    medicine_name: str
    scheduled_time: str
    action: str
    snoozed_for: Optional[int] = None
    logged_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class SymptomQuery(BaseModel):
    symptoms: str

# Helpers
def hash_password(password: str) -> str: return pwd_context.hash(password)
def verify_password(plain, hashed) -> bool: return pwd_context.verify(plain, hashed)
def create_token(user_id: str) -> str: return jwt.encode({"user_id": user_id}, JWT_SECRET, algorithm=JWT_ALGORITHM)
def decode_token(token: str) -> dict:
    try: return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except: raise HTTPException(status_code=401, detail="Invalid token")

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token_data = decode_token(credentials.credentials)
    user = await db.users.find_one({"id": token_data["user_id"]}, {"_id": 0})
    if not user: raise HTTPException(status_code=401, detail="User not found")
    return user

# Routes
@api_router.post("/auth/register")
async def register(user_data: UserRegister):
    if await db.users.find_one({"email": user_data.email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    user = User(email=user_data.email, name=user_data.name)
    user_dict = user.model_dump()
    user_dict['password'] = hash_password(user_data.password)
    user_dict['created_at'] = user_dict['created_at'].isoformat()
    await db.users.insert_one(user_dict)
    return {"token": create_token(user.id), "user": {"id": user.id, "email": user.email, "name": user.name}}

@api_router.post("/auth/login")
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user or not verify_password(credentials.password, user['password']):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return {"token": create_token(user['id']), "user": {"id": user['id'], "email": user['email'], "name": user['name']}}

@api_router.post("/medicines")
async def create_medicine(medicine_data: MedicineCreate, user: dict = Depends(get_current_user)):
    medicine = Medicine(user_id=user['id'], **medicine_data.model_dump())
    med_dict = medicine.model_dump()
    med_dict['created_at'] = med_dict['created_at'].isoformat()
    await db.medicines.insert_one(med_dict)
    return medicine

@api_router.get("/medicines")
async def get_medicines(user: dict = Depends(get_current_user)):
    return await db.medicines.find({"user_id": user['id'], "active": True}, {"_id": 0}).to_list(1000)

@api_router.delete("/medicines/{medicine_id}")
async def delete_medicine(medicine_id: str, user: dict = Depends(get_current_user)):
    await db.medicines.update_one({"id": medicine_id, "user_id": user['id']}, {"$set": {"active": False}})
    return {"message": "Medicine deleted"}

@api_router.post("/medicines/logs")
async def create_log(log_data: MedicineLogCreate, user: dict = Depends(get_current_user)):
    log = MedicineLog(user_id=user['id'], **log_data.model_dump())
    log_dict = log.model_dump()
    log_dict['logged_at'] = log_dict['logged_at'].isoformat()
    await db.medicine_logs.insert_one(log_dict)
    return log

@api_router.get("/medicines/logs")
async def get_logs(user: dict = Depends(get_current_user)):
    return await db.medicine_logs.find({"user_id": user['id']}, {"_id": 0}).sort("logged_at", -1).to_list(1000)

# --- NEW ENDPOINT FOR SYMPTOM CHECKER ---
@api_router.post("/get-help")
async def get_medical_advice(data: SymptomQuery, user: dict = Depends(get_current_user)):
    query = data.symptoms.lower()
    results = []
    
    # Simple Keyword Matching
    for symptom, info in MEDICAL_DATA.items():
        if symptom in query:
            results.append({
                "symptom": symptom.capitalize(),
                "medicines": info["meds"],
                "advice": info["advice"]
            })
            
    if not results:
        # Default fallback
        return {
            "found": False,
            "message": "I'm not sure about that. Please consult a doctor for specific advice."
        }
        
    return {"found": True, "results": results}

@api_router.get("/")
async def api_root(): return {"message": "MedNotify API"}

app.include_router(api_router)

@app.get("/")
async def global_root(): return {"message": "Server is awake"}

app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','), allow_methods=["*"], allow_headers=["*"])

@app.on_event("shutdown")
async def shutdown_db_client(): client.close()