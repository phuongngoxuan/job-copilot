"""Declarative base shared by all ORM models (and used by Alembic autogenerate)."""

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass
