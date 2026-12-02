import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "../api/client";

export default function TaskDetailsPage() {
  const { taskId } = useParams();
  const navigate = useNavigate();

  const [task, setTask] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("Todo");
  const [priority, setPriority] = useState("Medium");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    let active = true;

    async function fetchTask() {
      setLoading(true);
      setError("");
      try {
        const data = await apiRequest(`/tasks/${taskId}`);
        if (!active) return;
        setTask(data);
        setTitle(data.title || "");
        setDescription(data.description || "");
        setStatus(data.status || "Todo");
        setPriority(data.priority || "Medium");
        setAssigneeId(data.assignee_id ? String(data.assignee_id) : "");
        setDueDate(data.due_date ? data.due_date.slice(0, 10) : "");
      } catch (err) {
        if (active) setError(err.message || "Failed to load task.");
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchTask();
    return () => {
      active = false;
    };
  }, [taskId]);

  async function handleSave(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    setSaving(true);

    try {
      const updated = await apiRequest(`/tasks/${taskId}`, {
        method: "PATCH",
        body: {
          title: title.trim(),
          description: description.trim() || null,
          status,
          priority,
          assignee_id: assigneeId ? Number(assigneeId) : null,
          due_date: dueDate ? new Date(dueDate).toISOString() : null,
        },
      });
      setTask(updated);
      setFeedback("Task updated successfully.");
    } catch (err) {
      setError(err.message || "Failed to update task.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setError("");
    try {
      await apiRequest(`/tasks/${taskId}`, { method: "DELETE" });
      navigate(task?.project_id ? `/projects/${task.project_id}` : "/projects");
    } catch (err) {
      setError(err.message || "Unable to delete task.");
    }
  }

  if (loading) {
    return <div className="status-box">Loading task details...</div>;
  }

  if (!task) {
    return (
      <div className="page-container">
        <div className="alert alert-error">{error || "Task not found."}</div>
        <Link to="/projects" className="btn btn-secondary">
          Back to Projects
        </Link>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <Link to={`/projects/${task.project_id}`} className="muted small">
            ← Back to Project
          </Link>
          <h1>Task Details</h1>
        </div>
        <button type="button" className="btn btn-danger" onClick={handleDelete}>
          Delete Task
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <form onSubmit={handleSave} className="card form-stack">
        <label>
          Title
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </label>

        <label>
          Description
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>

        <div className="two-col">
          <label>
            Status
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Todo">Todo</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>
          </label>

          <label>
            Priority
            <select value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </label>
        </div>

        <div className="two-col">
          <label>
            Assignee User ID
            <input
              type="number"
              min="1"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              placeholder="Optional user ID"
            />
          </label>

          <label>
            Due Date
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>
        </div>

        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}