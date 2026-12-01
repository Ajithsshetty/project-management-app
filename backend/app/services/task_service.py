import math
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AuthorizationError, BusinessRuleError, ResourceNotFoundError
from app.models.project import Project
from app.models.task import Task, TaskPriority, TaskStatus
from app.models.user import User
from app.pbac import Action, PolicyEngine, authorize
from app.schemas.task import (
    PaginatedTaskResponse,
    TaskCreateRequest,
    TaskResponse,
    TaskUpdateRequest,
)

_policy_engine = PolicyEngine()


class TaskService:
    @staticmethod
    def _get_project_or_404(db: Session, project_id: int) -> Project:
        project = db.scalar(
            select(Project)
            .options(selectinload(Project.members), selectinload(Project.owner))
            .where(Project.id == project_id)
        )
        if project is None:
            raise ResourceNotFoundError(f"Project {project_id} not found")
        return project

    @staticmethod
    def _get_task_or_404(db: Session, task_id: int) -> Task:
        task = db.scalar(
            select(Task)
            .options(
                selectinload(Task.project).selectinload(Project.members),
                selectinload(Task.project).selectinload(Project.owner),
            )
            .where(Task.id == task_id)
        )
        if task is None:
            raise ResourceNotFoundError(f"Task {task_id} not found")
        return task

    @staticmethod
    def _validate_assignee_is_member(db: Session, project: Project, assignee_id: int | None) -> None:
        if assignee_id is None:
            return
        member_ids = {m.id for m in project.members} | {project.owner_id}
        if assignee_id not in member_ids:
            raise BusinessRuleError("Assignee must be a member of the project", status_code=400)
        assignee = db.scalar(select(User).where(User.id == assignee_id))
        if assignee is None:
            raise ResourceNotFoundError(f"Assignee user {assignee_id} not found")

    @staticmethod
    def create_task(
        db: Session,
        current_user: User,
        project_id: int,
        payload: TaskCreateRequest,
    ) -> TaskResponse:
        project = TaskService._get_project_or_404(db, project_id)
        if not authorize(current_user, Action.TASK_CREATE, project):
            raise AuthorizationError("Only project members may create tasks")

        TaskService._validate_assignee_is_member(db, project, payload.assignee_id)

        task = Task(
            project_id=project.id,
            title=payload.title.strip(),
            description=payload.description.strip() if payload.description else None,
            status=payload.status,
            priority=payload.priority,
            due_date=payload.due_date,
            created_by=current_user.id,
            assignee_id=payload.assignee_id,
        )

        if task.status == TaskStatus.COMPLETED:
            decision = _policy_engine.evaluate(
                user=current_user,
                action=Action.TASK_COMPLETE,
                resource=task,
                context={"project": project},
            )
            if not decision.allowed:
                raise BusinessRuleError(decision.reason, status_code=400)

        db.add(task)
        db.commit()
        db.refresh(task)
        return TaskResponse.model_validate(task)

    @staticmethod
    def list_tasks(
        db: Session,
        current_user: User,
        project_id: int,
        search: str | None = None,
        status: TaskStatus | None = None,
        priority: TaskPriority | None = None,
        page: int = 1,
        page_size: int = 10,
    ) -> PaginatedTaskResponse:
        project = TaskService._get_project_or_404(db, project_id)
        if not authorize(current_user, Action.TASK_VIEW, project):
            raise AuthorizationError("Only project members may view tasks in this project")

        filters = [Task.project_id == project.id]
        if status is not None:
            filters.append(Task.status == status)
        if priority is not None:
            filters.append(Task.priority == priority)
        if search and search.strip():
            pattern = f"%{search.strip()}%"
            filters.append(
                or_(
                    Task.title.ilike(pattern),
                    Task.description.ilike(pattern),
                )
            )

        total = db.scalar(select(func.count(Task.id)).where(*filters)) or 0
        total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
        offset = (page - 1) * page_size

        stmt = (
            select(Task)
            .where(*filters)
            .order_by(Task.created_at.desc())
            .offset(offset)
            .limit(page_size)
        )
        tasks = list(db.scalars(stmt).all())

        return PaginatedTaskResponse(
            items=[TaskResponse.model_validate(t) for t in tasks],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    @staticmethod
    def get_task(db: Session, current_user: User, task_id: int) -> TaskResponse:
        task = TaskService._get_task_or_404(db, task_id)
        if not authorize(current_user, Action.TASK_VIEW, task.project):
            raise AuthorizationError("Only project members may view this task")
        return TaskResponse.model_validate(task)

    @staticmethod
    def update_task(
        db: Session,
        current_user: User,
        task_id: int,
        payload: TaskUpdateRequest,
    ) -> TaskResponse:
        task = TaskService._get_task_or_404(db, task_id)
        project = task.project

        if not authorize(current_user, Action.TASK_UPDATE, task, context={"project": project}):
            raise AuthorizationError(
                "Only the task creator or assigned user may update this task"
            )

        updates = payload.model_dump(exclude_unset=True)
        if "assignee_id" in updates:
            TaskService._validate_assignee_is_member(db, project, updates["assignee_id"])

        target_status = updates.get("status", task.status)
        if target_status == TaskStatus.COMPLETED:
            completion_check = _policy_engine.evaluate(
                user=current_user,
                action=Action.TASK_COMPLETE,
                resource=task,
                context={"project": project, "updates": updates},
            )
            if not completion_check.allowed:
                raise BusinessRuleError(completion_check.reason, status_code=400)

        for field, value in updates.items():
            if field == "title" and isinstance(value, str):
                setattr(task, field, value.strip())
            elif field == "description" and isinstance(value, str):
                setattr(task, field, value.strip())
            else:
                setattr(task, field, value)

        db.commit()
        db.refresh(task)
        return TaskResponse.model_validate(task)

    @staticmethod
    def delete_task(db: Session, current_user: User, task_id: int) -> None:
        task = TaskService._get_task_or_404(db, task_id)
        project = task.project

        decision = _policy_engine.evaluate(
            user=current_user,
            action=Action.TASK_DELETE,
            resource=task,
            context={"project": project},
        )
        if not decision.allowed:
            raise AuthorizationError(decision.reason)

        db.delete(task)
        db.commit()