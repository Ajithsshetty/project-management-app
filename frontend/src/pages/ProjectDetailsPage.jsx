import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";

const STATUS_OPTIONS = ["", "Todo", "In Progress", "Completed"];
const PRIORITY_OPTIONS = ["", "Low", "Medium", "High"];

export default function ProjectDetailsPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [totalTasks, setTotalTasks] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");

  // Project edit state
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");

  // Member management state
  const [memberEmailOrId, setMemberEmailOrId] = useState("");

  // New task form state
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskPriority, setTaskPriority] = useState("Medium");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [taskAssigneeId, setTaskAssigneeId] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  async function loadProject() {
    const data = await apiRequest(`/projects/${projectId}`);
    setProject(data);
    setEditTitle(data.title || "");
    setEditDescription(data.description || "");
  }

  async function loadTasks() {
    const res = await apiRequest(`/projects/${projectId}/tasks`, {
      params: {
        q: search.trim() || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        page,
        page_size: pageSize,
      },
    });
    if (Array.isArray(res)) {
      setTasks(res);
      setTotalTasks(res.length);
    } else {
      setTasks(res?.items || []);
      setTotalTasks(res?.total ?? (res?.items?.length || 0));
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      setLoading(true);
      setError("");
      try {
        await loadProject();
        if (active) await loadTasks();
      } catch (err) {
        if (active) setError(err.message || "Failed to load project details.");
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [projectId]);

  useEffect(() => {
    if (!project) return;
    loadTasks().catch((err) => setError(err.message || "Failed to load tasks."));
  }, [page, search, statusFilter, priorityFilter]);

  async function handleUpdateProject(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      await apiRequest(`/projects/${projectId}`, {
        method: "PATCH",
        body: {
          title: editTitle.trim(),
          description: editDescription.trim() || null,
        },
      });
      setFeedback("Project updated.");
      await loadProject();
    } catch (err) {
      setError(err.message || "Unable to update project.");
    }
  }

  async function handleDeleteProject() {
    setError("");
    try {
      await apiRequest(`/projects/${projectId}`, { method: "DELETE" });
      navigate("/projects");
    } catch (err) {
      setError(err.message || "Unable to delete project.");
    }
  }

  async function handleAddMember(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    if (!memberEmailOrId.trim()) return;

    const numericId = Number(memberEmailOrId.trim());
    const body = Number.isInteger(numericId) && numericId > 0
      ? { user_id: numericId }
      : { email: memberEmailOrId.trim() };

    try {
      await apiRequest(`/projects/${projectId}/members`, {
        method: "POST",
        body,
      });
      setMemberEmailOrId("");
      setFeedback("Member added.");
      await loadProject();
    } catch (err) {
      setError(err.message || "Failed to add member.");
    }
  }

  async function handleRemoveMember(memberId) {
    setError("");
    setFeedback("");
    try {
      await apiRequest(`/projects/${projectId}/members/${memberId}`, {
        method: "DELETE",
      });
      setFeedback("Member removed.");
      await loadProject();
    } catch (err) {
      setError(err.message || "Failed to remove member.");
    }
  }

  async function handleCreateTask(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    if (!taskTitle.trim()) {
      setError("Task title is required.");
      return;
    }

    try {
      await apiRequest(`/projects/${projectId}/tasks`, {
        method: "POST",
        body: {
          title: taskTitle.trim(),
          description: taskDescription.trim() || null,
          priority: taskPriority,
          due_date: taskDueDate ? new Date(taskDueDate).toISOString() : null,
          assignee_id: taskAssigneeId ? Number(taskAssigneeId) : null,
        },
      });
      setTaskTitle("");
      setTaskDescription("");
      setTaskDueDate("");
      setTaskAssigneeId("");
      setFeedback("Task created.");
      setPage(1);
      await loadTasks();
    } catch (err) {
      setError(err.message || "Failed to create task.");
    }
  }

  if (loading) {
    return <div className="status-box">Loading project...</div>;
  }

  if (!project) {
    return (
      <div className="page-container">
        <div className="alert alert-error">{error || "Project not found."}</div>
        <Link to="/projects" className="btn btn-secondary">
          Back to Projects
        </Link>
      </div>
    );
  }

  const members = project.members || [];
  const isOwner = user && project.owner_id === user.id;
  const totalPages = Math.max(1, Math.ceil(totalTasks / pageSize));

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <Link to="/projects" className="muted small">← Back to Projects</Link>
          <h1>{project.title}</h1>
          <p className="muted">{project.description || "No description"}</p>
        </div>
        {isOwner && (
          <button type="button" className="btn btn-danger" onClick={handleDeleteProject}>
            Delete Project
          </button>
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <div className="two-col">
        {isOwner && (
          <form onSubmit={handleUpdateProject} className="card form-stack">
            <h3>Edit Project</h3>
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              required
            />
            <textarea
              rows={3}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              placeholder="Project description"
            />
            <button type="submit" className="btn btn-secondary">
              Save Project Changes
            </button>
          </form>
        )}

        <div className="card form-stack">
          <h3>Project Members ({members.length})</h3>
          <ul className="list-clean">
            {members.map((m) => (
              <li key={m.id} className="list-row">
                <span>
                  {m.full_name || m.email} {m.id === project.owner_id ? "(Owner)" : ""}
                </span>
                {isOwner && m.id !== project.owner_id && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => handleRemoveMember(m.id)}
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>

          {isOwner && (
            <form onSubmit={handleAddMember} className="inline-form">
              <input
                type="text"
                value={memberEmailOrId}
                onChange={(e) => setMemberEmailOrId(e.target.value)}
                placeholder="User ID or email"
              />
              <button type="submit" className="btn btn-primary btn-sm">
                Add Member
              </button>
            </form>
          )}
        </div>
      </div>

      <form onSubmit={handleCreateTask} className="card form-grid section-card">
        <h3>Create Task</h3>
        <input
          type="text"
          value={taskTitle}
          onChange={(e) => setTaskTitle(e.target.value)}
          placeholder="Task title"
          required
        />
        <input
          type="text"
          value={taskDescription}
          onChange={(e) => setTaskDescription(e.target.value)}
          placeholder="Description"
        />
        <select value={taskPriority} onChange={(e) => setTaskPriority(e.target.value)}>
          <option value="Low">Low Priority</option>
          <option value="Medium">Medium Priority</option>
          <option value="High">High Priority</option>
        </select>
        <input
          type="date"
          value={taskDueDate}
          onChange={(e) => setTaskDueDate(e.target.value)}
        />
        <select
          value={taskAssigneeId}
          onChange={(e) => setTaskAssigneeId(e.target.value)}
        >
          <option value="">Unassigned</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.full_name || m.email}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn-primary">
          Add Task
        </button>
      </form>

      <section className="card section-card">
        <h3>Tasks</h3>
        <div className="filters-row">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search tasks..."
          />
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
          >
            {STATUS_OPTIONS.map((st) => (
              <option key={st || "all-status"} value={st}>
                {st || "All Statuses"}
              </option>
            ))}
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => {
              setPage(1);
              setPriorityFilter(e.target.value);
            }}
          >
            {PRIORITY_OPTIONS.map((pr) => (
              <option key={pr || "all-priority"} value={pr}>
                {pr || "All Priorities"}
              </option>
            ))}
          </select>
        </div>

        {tasks.length === 0 ? (
          <p className="empty-state">No tasks match the current filters.</p>
        ) : (
          <ul className="list-clean">
            {tasks.map((task) => (
              <li key={task.id} className="list-row">
                <div>
                  <Link to={`/tasks/${task.id}`} className="row-title">
                    {task.title}
                  </Link>
                  <p className="muted small">
                    Status: <strong>{task.status}</strong> · Priority:{" "}
                    <strong>{task.priority}</strong>
                  </p>
                </div>
                <Link to={`/tasks/${task.id}`} className="btn btn-secondary btn-sm">
                  Details
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className="pagination-row">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span className="muted small">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </button>
        </div>
      </section>
    </div>
  );
}