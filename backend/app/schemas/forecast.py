from pydantic import BaseModel, Field


class LocationInput(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class SystemStatus(BaseModel):
    status: str
    app: str
    version: str
    message: str