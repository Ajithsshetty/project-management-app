from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AuthorizationError, BusinessRuleError, ResourceNotFoundError
from app.models.project import Project, project_members
from app.models.user import User
from app.pbac import Action, PolicyEngine, authorize
from app.schemas.project import (
    AddProjectMemberRequest,
    ProjectCreateRequest,
    ProjectListResponse,
    ProjectResponse,
    ProjectUpdateRequest,
)


class ProjectService:
    @staticmethod
    def _get_project_or_404(db: Session, project_id: int) -> Project:
        stmt = (
            select(Project)
            .options(selectinload(Project.members), selectinload(Project.owner))
            .where(Project.id == project_id)
        )
        project = db.scalar(stmt)
        if project is None:
            raise ResourceNotFoundError(f"Project {project_id} not found")
        return project

    @staticmethod
    def create_project(
        db: Session,
        current_user: User,
        payload: ProjectCreateRequest,
    ) -> ProjectResponse:
        project = Project(
            title=payload.title.strip(),
            description=payload.description.strip() if payload.description else None,
            owner_id=current_user.id,
        )
        db.add(project)
        db.flush()

        # Creator/owner is automatically a member of the project
        db.execute(
            project_members.insert().values(project_id=project.id, user_id=current_user.id)
        )
        db.commit()
        refreshed = ProjectService._get_project_or_404(db, project.id)
        return ProjectResponse.model_validate(refreshed)

    @staticmethod
    def list_projects(db: Session, current_user: User) -> ProjectListResponse:
        stmt = (
            select(Project)
            .options(selectinload(Project.members), selectinload(Project.owner))
            .outerjoin(project_members, Project.id == project_members.c.project_id)
            .where(
                or_(
                    Project.owner_id == current_user.id,
                    project_members.c.user_id == current_user.id,
                )
            )
            .distinct()
            .order_by(Project.created_at.desc())
        )
        projects = list(db.scalars(stmt).all())
        visible_projects = [
            p for p in projects if authorize(current_user, Action.PROJECT_VIEW, p)
        ]
        return ProjectListResponse(
            items=[ProjectResponse.model_validate(p) for p in visible_projects],
            total=len(visible_projects),
        )

    @staticmethod
    def get_project(db: Session, current_user: User, project_id: int) -> ProjectResponse:
        project = ProjectService._get_project_or_404(db, project_id)
        if not authorize(current_user, Action.PROJECT_VIEW, project):
            raise AuthorizationError("You do not have access to view this project")
        return ProjectResponse.model_validate(project)

    @staticmethod
    def update_project(
        db: Session,
        current_user: User,
        project_id: int,
        payload: ProjectUpdateRequest,
    ) -> ProjectResponse:
        project = ProjectService._get_project_or_404(db, project_id)
        if not authorize(current_user, Action.PROJECT_UPDATE, project):
            raise AuthorizationError("Only the project owner may update project details")

        if payload.title is not None:
            project.title = payload.title.strip()
        if payload.description is not None:
            project.description = payload.description.strip()

        db.commit()
        refreshed = ProjectService._get_project_or_404(db, project.id)
        return ProjectResponse.model_validate(refreshed)

    @staticmethod
    def delete_project(db: Session, current_user: User, project_id: int) -> None:
        project = ProjectService._get_project_or_404(db, project_id)
        if not authorize(current_user, Action.PROJECT_DELETE, project):
            raise AuthorizationError("Only the project owner may delete this project")

        db.delete(project)
        db.commit()

    @staticmethod
    def add_member(
        db: Session,
        current_user: User,
        project_id: int,
        payload: AddProjectMemberRequest,
    ) -> ProjectResponse:
        project = ProjectService._get_project_or_404(db, project_id)
        if not authorize(current_user, Action.PROJECT_MANAGE_MEMBERS, project):
            raise AuthorizationError("Only the project owner may add project members")

        if payload.user_id is not None:
            target_user = db.scalar(select(User).where(User.id == payload.user_id))
        elif payload.email is not None:
            normalized_email = payload.email.strip().lower()
            target_user = db.scalar(select(User).where(User.email == normalized_email))
        else:
            raise BusinessRuleError("Provide either user_id or email to add a member", status_code=400)

        if target_user is None:
            raise ResourceNotFoundError("Target user not found")

        if any(m.id == target_user.id for m in project.members):
            raise BusinessRuleError("User is already a member of this project", status_code=409)

        db.execute(
            project_members.insert().values(project_id=project.id, user_id=target_user.id)
        )
        db.commit()
        refreshed = ProjectService._get_project_or_404(db, project.id)
        return ProjectResponse.model_validate(refreshed)

    @staticmethod
    def remove_member(
        db: Session,
        current_user: User,
        project_id: int,
        member_user_id: int,
    ) -> ProjectResponse:
        project = ProjectService._get_project_or_404(db, project_id)
        if not authorize(current_user, Action.PROJECT_MANAGE_MEMBERS, project):
            raise AuthorizationError("Only the project owner may remove project members")

        if member_user_id == project.owner_id:
            raise BusinessRuleError("Project owner cannot be removed from the project", status_code=400)

        if not any(m.id == member_user_id for m in project.members):
            raise ResourceNotFoundError("User is not a member of this project")

        db.execute(
            project_members.delete().where(
                project_members.c.project_id == project.id,
                project_members.c.user_id == member_user_id,
            )
        )
        db.commit()
        refreshed = ProjectService._get_project_or_404(db, project.id)
        return ProjectResponse.model_validate(refreshed)