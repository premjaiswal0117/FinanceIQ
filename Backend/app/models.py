from datetime import date
from pydantic import BaseModel, Field, StringConstraints
from typing import Annotated, Optional, List


class UserSignup(BaseModel):
    email: str
    password: str
    full_name: str


class UserLogin(BaseModel):
    email: str
    password: str


class ForgotPasswordRequest(BaseModel):
    email: str


class UserResponse(BaseModel):
    id: int
    user_id: str
    email: str
    full_name: Optional[str] = None
    role: Optional[str] = "user"
    is_demo: bool = False
    created_at: Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class TransactionCreate(BaseModel):
    date: str
    transaction_type: str  # 'Income' | 'Expense'
    category: str
    amount: float
    payment_mode: Optional[str] = "UPI"
    location: Optional[str] = "Online"
    notes: Optional[str] = ""


class MonthSummaryResponse(BaseModel):
    year: int
    month: int
    income: float
    expenses: float
    balance: float
    savings_rate: float
    transaction_count: int


GoalName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
GoalTarget = Annotated[float, Field(ge=0.01, le=9999999999.99, allow_inf_nan=False)]
GoalSavings = Annotated[float, Field(ge=0, le=9999999999.99, allow_inf_nan=False)]


class GoalCreate(BaseModel):
    name: GoalName
    target_amount: GoalTarget
    current_saved: Optional[GoalSavings] = 0.0
    target_date: date
    initial_monthly_target: Optional[GoalTarget] = None


class GoalUpdate(BaseModel):
    name: Optional[GoalName] = None
    target_amount: Optional[GoalTarget] = None
    current_saved: Optional[GoalSavings] = None
    target_date: Optional[date] = None


class GoalResponse(BaseModel):
    goal_id: str
    user_id: str
    name: str
    target_amount: float
    current_saved: float
    remaining_amount: float
    progress_percent: float
    target_date: str
    months_remaining: int
    original_monthly_target: float
    current_required_monthly_saving: float
    actual_monthly_saving: float
    shortfall_or_extra: float
    status: str  # Ahead | On Track | Behind | Completed
    created_at: Optional[str] = None


class BulkTransactionItem(BaseModel):
    date: str
    transaction_type: str  # 'Income' | 'Expense'
    category: Optional[str] = "Other"
    amount: float
    payment_mode: Optional[str] = "Bank"
    location: Optional[str] = "Unknown"
    notes: Optional[str] = ""


class BulkTransactionRequest(BaseModel):
    transactions: List[dict]


class BulkTransactionResponse(BaseModel):
    status: str
    imported: int
    skipped: int
    failed: int
    errors: List[str] = []


class ChatMonth(BaseModel):
    year: int = Field(ge=1, le=9999)
    month: int = Field(ge=1, le=12)


class ChatMessageRequest(BaseModel):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]
    month: Optional[int] = Field(None, ge=1, le=12)
    year: Optional[int] = Field(None, ge=1, le=9999)
    date: Optional[date] = None
    comparison_months: Optional[tuple[ChatMonth, ChatMonth]] = None
    openai_opt_in: bool = Field(default=False, strict=True)


class ChatResponse(BaseModel):
    reply: str
    provider: str
    configured: bool
    provider_label: Optional[str] = None
    model: Optional[str] = None
    setup_required: Optional[str] = None
    data_points: Optional[dict] = None
    comparison_months: Optional[tuple[ChatMonth, ChatMonth]] = None


