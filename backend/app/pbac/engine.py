from dataclasses import dataclass
from typing import Any

from app.models.project import Project
from app.models.task import Task, TaskStatus
from app.models.user import User
from app.pbac.policies import Action, load_policies


@dataclass(frozen=True)
class AuthorizationResult:
    allowed: bool
    reason: str


class PolicyEngine:
    def __init__(self, policies: dict[str, dict[str, Any]] | None = None) -> None:
        self.policies = policies if policies is not None else load_policies()

    @staticmethod
    def _is_project_owner(user: User, project: Project) -> bool:
        return project.owner_id == user.id

    @staticmethod
    def _is_project_member(user: User, project: Project) -> bool:
        if project.owner_id == user.id:
            return True
        return any(member.id == user.id for member in (project.members or []))

    @staticmethod
    def _is_task_creator_or_assignee(user: User, task: Task) -> bool:
        return task.created_by == user.id or task.assignee_id == user.id

    @staticmethod
    def _has_required_task_info(task: Task, proposed_updates: dict[str, Any] | None = None) -> bool:
        updates = proposed_updates or {}
        title = updates.get("title", task.title)
        description = updates.get("description", task.description)
        priority = updates.get("priority", task.priority)
        due_date = updates.get("due_date", task.due_date)

        has_title = isinstance(title, str) and len(title.strip()) > 0
        has_description = isinstance(description, str) and len(description.strip()) > 0
        has_priority = priority is not None
        has_due_date = due_date is not None

        return has_title and has_description and has_priority and has_due_date

    def evaluate(
        self,
        user: User,
        action: Action | str,
        resource: Project | Task,
        context: dict[str, Any] | None = None,
    ) -> AuthorizationResult:
        action_key = action.value if isinstance(action, Action) else str(action)
        rule = self.policies.get(action_key)
        if rule is None:
            return AuthorizationResult(allowed=False, reason=f"Unknown action '{action_key}'")

        ctx = context or {}

        if isinstance(resource, Project):
            project = resource
            task = None
        elif isinstance(resource, Task):
            task = resource
            project = ctx.get("project") or task.project
            if project is None:
                return AuthorizationResult(allowed=False, reason="Project context is required")
        else:
            return AuthorizationResult(allowed=False, reason="Unsupported resource type")

        if rule.get("require_project_owner") and not self._is_project_owner(user, project):
            return AuthorizationResult(allowed=False, reason="User is not the project owner")

        if rule.get("require_project_member") and not self._is_project_member(user, project):
            return AuthorizationResult(allowed=False, reason="User is not a project member")

        if task is not None:
            required_status = rule.get("required_task_status")
            if required_status is not None:
                current_status = task.status.value if isinstance(task.status, TaskStatus) else str(task.status)
                if current_status != required_status:
                    return AuthorizationResult(
                        allowed=False,
                        reason=f"Task status must be '{required_status}' for this action",
                    )

            if rule.get("allow_task_creator_or_assignee") and not self._is_task_creator_or_assignee(user, task):
                return AuthorizationResult(
                    allowed=False,
                    reason="User must be the task creator or assignee",
                )

            if rule.get("require_assignee_for_completion"):
                proposed_updates = ctx.get("updates") or {}
                assignee_id = proposed_updates.get("assignee_id", task.assignee_id)
                if assignee_id is None:
                    return AuthorizationResult(
                        allowed=False,
                        reason="Task must have an assignee before it can be completed",
                    )

            if rule.get("require_complete_task_info"):
                proposed_updates = ctx.get("updates") or {}
                if not self._has_required_task_info(task, proposed_updates):
                    return AuthorizationResult(
                        allowed=False,
                        reason="All required task information (title, description, priority, due date) must be completed",
                    )

        return AuthorizationResult(allowed=True, reason="Policy satisfied")


_default_engine = PolicyEngine()


def authorize(
    user: User,
    action: Action | str,
    resource: Project | Task,
    context: dict[str, Any] | None = None,
    engine: PolicyEngine = _default_engine,
) -> bool:
    return engine.evaluate(user=user, action=action, resource=resource, context=context).allowed