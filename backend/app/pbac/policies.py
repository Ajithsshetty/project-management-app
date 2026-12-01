from enum import Enum
import json
from pathlib import Path
from typing import Any


class Action(str, Enum):
    PROJECT_VIEW = "project:view"
    PROJECT_UPDATE = "project:update"
    PROJECT_DELETE = "project:delete"
    PROJECT_MANAGE_MEMBERS = "project:manage_members"
    TASK_CREATE = "task:create"
    TASK_VIEW = "task:view"
    TASK_UPDATE = "task:update"
    TASK_DELETE = "task:delete"
    TASK_COMPLETE = "task:complete"


DEFAULT_POLICIES_PATH = Path(__file__).with_name("policies.json")


def load_policies(policy_file: Path = DEFAULT_POLICIES_PATH) -> dict[str, dict[str, Any]]:
    with policy_file.open("r", encoding="utf-8") as handle:
        data = json.load(handle)
    policies = data.get("policies")
    if not isinstance(policies, dict):
        raise ValueError("Invalid PBAC policy configuration: missing 'policies' object")
    return policies