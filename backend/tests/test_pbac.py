from datetime import datetime, timedelta, timezone

from app.models.project import Project
from app.models.task import Task, TaskPriority, TaskStatus
from app.models.user import User
from app.pbac import Action, PolicyEngine, authorize


def _make_user(user_id: int, email: str) -> User:
    return User(
        id=user_id,
        full_name=f"User {user_id}",
        email=email,
        hashed_password="hashed-password",
    )


def test_project_visibility_and_owner_actions():
    owner = _make_user(1, "owner@example.com")
    member = _make_user(2, "member@example.com")
    outsider = _make_user(3, "outsider@example.com")

    project = Project(
        id=10,
        title="Core Platform",
        description="Main project",
        owner_id=owner.id,
        owner=owner,
        members=[owner, member],
    )

    assert authorize(owner, Action.PROJECT_VIEW, project) is True
    assert authorize(member, Action.PROJECT_VIEW, project) is True
    assert authorize(outsider, Action.PROJECT_VIEW, project) is False

    assert authorize(owner, Action.PROJECT_UPDATE, project) is True
    assert authorize(member, Action.PROJECT_UPDATE, project) is False
    assert authorize(owner, Action.PROJECT_DELETE, project) is True
    assert authorize(member, Action.PROJECT_DELETE, project) is False


def test_task_update_delete_and_completion_policies():
    owner = _make_user(1, "owner@example.com")
    creator = _make_user(2, "creator@example.com")
    assignee = _make_user(3, "assignee@example.com")
    other_member = _make_user(4, "other@example.com")

    project = Project(
        id=20,
        title="Backend API",
        description="API work",
        owner_id=owner.id,
        owner=owner,
        members=[owner, creator, assignee, other_member],
    )

    task = Task(
        id=50,
        project_id=project.id,
        project=project,
        title="Implement PBAC",
        description="Centralized authorization rules",
        status=TaskStatus.TODO,
        priority=TaskPriority.HIGH,
        due_date=datetime.now(timezone.utc) + timedelta(days=3),
        created_by=creator.id,
        assignee_id=assignee.id,
    )

    engine = PolicyEngine()

    # Task update: creator or assignee allowed; unrelated member denied
    assert engine.evaluate(creator, Action.TASK_UPDATE, task).allowed is True
    assert engine.evaluate(assignee, Action.TASK_UPDATE, task).allowed is True
    assert engine.evaluate(other_member, Action.TASK_UPDATE, task).allowed is False

    # Task delete: only when status is Todo AND user is project owner
    assert engine.evaluate(owner, Action.TASK_DELETE, task).allowed is True
    assert engine.evaluate(creator, Action.TASK_DELETE, task).allowed is False

    task.status = TaskStatus.IN_PROGRESS
    assert engine.evaluate(owner, Action.TASK_DELETE, task).allowed is False

    # Task completion: requires assignee and complete task fields
    assert engine.evaluate(assignee, Action.TASK_COMPLETE, task).allowed is True

    task.assignee_id = None
    assert engine.evaluate(assignee, Action.TASK_COMPLETE, task).allowed is False

    task.assignee_id = assignee.id
    task.description = ""
    assert engine.evaluate(assignee, Action.TASK_COMPLETE, task).allowed is False