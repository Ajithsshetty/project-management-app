import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api/client";

export default function ProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  async function loadProjects() {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/projects");
      setProjects(Array.isArray(data) ? data : data?.items || []);
    } catch (err) {
      setError(err.message || "Could not load projects.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProjects();
  }, []);

  async function handleCreateProject(e) {
    e.preventDefault();
    setError("");
    setFeedback("");

    if (!title.trim()) {
      setError("Project title is required.");
      return;
    }

    setCreating(true);
    try {
      const created = await apiRequest("/projects", {
        method: "POST",
        body: {
          title: title.trim(),
          description: description.trim() || null,
        },
      });
      setTitle("");
      setDescription("");
      setFeedback("Project created successfully.");
      setProjects((prev) => [created, ...prev]);
    } catch (err) {
      setError(err.message || "Failed to create project.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Projects</h1>
          <p className="muted">Projects where you are a member or owner.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <form onSubmit={handleCreateProject} className="card form-grid">
        <h3>New Project</h3>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Project title"
          required
        />
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short description (optional)"
        />
        <button type="submit" className="btn btn-primary" disabled={creating}>
          {creating ? "Creating..." : "Create Project"}
        </button>
      </form>

      {loading ? (
        <div className="status-box">Loading projects...</div>
      ) : projects.length === 0 ? (
        <div className="card empty-state">
          No projects available. Create your first project above.
        </div>
      ) : (
        <div className="cards-grid">
          {projects.map((project) => (
            <div key={project.id} className="card">
              <h3>{project.title}</h3>
              <p className="muted">{project.description || "No description provided."}</p>
              <div className="card-actions">
                <Link to={`/projects/${project.id}`} className="btn btn-primary btn-sm">
                  View Details & Tasks
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}