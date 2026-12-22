"""Request and response shapes. Pydantic validates every request body against
these before a route runs; a mismatch becomes a 400 validation_error."""

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, EmailStr, Field, StringConstraints, field_validator

# Strings are trimmed before their length is checked, so "   " counts as empty.
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=280)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]


# ---- auth -----------------------------------------------------------------

class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)

    @field_validator("password")
    @classmethod
    def fits_bcrypt(cls, value: str) -> str:
        # bcrypt only uses the first 72 bytes; accented letters or emoji take
        # several bytes each, so check bytes, not characters.
        if len(value.encode()) > 72:
            raise ValueError("Password is too long")
        return value


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=72)


class UserOut(BaseModel):
    id: int
    email: str
    created_at: datetime


class AuthOut(BaseModel):
    token: str
    user: UserOut


# ---- boards and pins ------------------------------------------------------

class BoardIn(BaseModel):
    title: Title
    description: Description = ""


class PinIn(BaseModel):
    external_id: int = Field(gt=0, le=2_147_483_647, description="Artwork id from GET /search")
    note: Note = ""


class PinUpdate(BaseModel):
    note: Note


class ReorderIn(BaseModel):
    pin_ids: list[int] = Field(max_length=1000, description="Every pin id on the board, in the new order")


class PinOut(BaseModel):
    id: int
    board_id: int
    external_id: int
    title: str
    artist: str
    date_display: str
    image_url: str
    lqip: str | None
    alt_text: str
    note: str
    position: int
    created_at: datetime


class BoardOut(BaseModel):
    id: int
    title: str
    description: str
    share_token: str | None
    mood_summary: str | None
    pin_count: int
    cover_images: list[str] = Field(description="Up to four image URLs for the board's cover")
    created_at: datetime
    updated_at: datetime


class BoardDetailOut(BoardOut):
    pins: list[PinOut]


class ShareOut(BaseModel):
    share_token: str


class MoodOut(BaseModel):
    mood_summary: str


class PublicPinOut(BaseModel):
    title: str
    artist: str
    date_display: str
    image_url: str
    lqip: str | None
    alt_text: str
    note: str


class PublicBoardOut(BaseModel):
    title: str
    description: str
    mood_summary: str | None
    pin_count: int
    created_at: datetime
    pins: list[PublicPinOut]


# ---- search ---------------------------------------------------------------

class ArtworkOut(BaseModel):
    id: int
    title: str
    artist: str
    date_display: str
    image_url: str
    thumb_url: str
    alt_text: str
    lqip: str | None = Field(description="Tiny blurred preview (data URI) shown while the image loads")
    width: int | None
    height: int | None
    saved_in: list[int] = Field(description="Ids of your boards that already contain this artwork")


class PageInfo(BaseModel):
    page: int
    limit: int
    total: int
    total_pages: int


class SearchOut(BaseModel):
    query: str
    results: list[ArtworkOut]
    pagination: PageInfo
