# TaskFlow PM — Project Management Platform

A lightweight project management web application inspired by Jira and Trello, built with **FastAPI**, **PostgreSQL**, **SQLAlchemy / Alembic**, **React (Vite)**, and **Docker**.

## Architecture Overview

- **Backend (`backend/`)**: Layered FastAPI architecture separating API routes (`app/api/routes`), business services (`app/services`), Pydantic schemas (`app/schemas`), SQLAlchemy ORM models (`app/models`), JWT authentication (`app/auth`), and a centralized Policy-Based Access Control engine (`app/pbac`).
- **Frontend (`frontend/`)**: React single-page application using React Router, a shared API client (`src/api/client.js`), an authentication context (`src/context/AuthContext.jsx`), and views for Login, Register, Dashboard, Projects, Project Details, and Task Details.
- **Database (`PostgreSQL`)**: Normalized relational schema with `users`, `projects`, `project_members`, and `tasks`, managed via Alembic migrations (`backend/alembic/versions`).

## Policy-Based Access Control (PBAC)

Authorization is centralized in `backend/app/pbac/engine.py` (`authorize(user, action, resource, context)`) with rules defined in `backend/app/pbac/policies.json`—avoiding RBAC and scattered permission checks:

- **Project View**: Allowed only for project members (including the owner).
- **Project Update / Delete / Manage Members**: Allowed only for the project owner.
- **Task Create / View**: Allowed only for project members.
- **Task Update**: Allowed if the user created the task or is assigned to the task.
- **Task Delete**: Allowed only when task status is `Todo` and the user is the project owner.
- **Task Completion**: Allowed only when the task has an assignee and required task fields (`title`, `description`, `priority`, `due_date`) are complete.

## Technology Choices

- **FastAPI + Pydantic**: Fast REST API development, strong request/response validation, and automatic OpenAPI/Swagger documentation (`/docs`).
- **PostgreSQL + Alembic**: Reliable relational integrity, foreign-key constraints, and versioned schema migrations.
- **React + Vite**: Fast local development and clean static bundle builds for container serving.
- **Docker & Docker Compose**: Reproducible multi-service startup with a single command.

## Environment Variables

Copy `.env.example` to `.env` and adjust values as needed:

- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_HOST`, `POSTGRES_PORT`, `DATABASE_URL`
- `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`
- `VITE_API_BASE_URL`

## Running with Docker

From the repository root:

```bash
docker compose up --build