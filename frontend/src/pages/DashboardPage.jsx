import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api/client";

export default function DashboardPage() {
  const [stats, setStats] = useState({
    totalProjects: 0,
    activeProjects: 0,
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
  });
  const [recentProjects, setRecentProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function fetchSummary() {
      setLoading(true);
      setError("");
      try {
        const projectsData = await apiRequest("/projects");
        const projects = Array.isArray(projectsData)
          ? projectsData
          : projectsData?.items || [];

        const taskLists = await Promise.all(
          projects.map(async (proj) => {
            try {
              const res = await apiRequest(`/projects/${proj.id}/tasks`, {
                params: { page: 1, page_size: 100 },
              });
              const items = Array.isArray(res) ? res : res?.items || [];
              return { projectId: proj.id, tasks: items };
            } catch {
              return { projectId: proj.id, tasks: [] };
            }
          })
        );

        const allTasks = taskLists.flatMap((entry) => entry.tasks);
        const completedCount = allTasks.filter((t) => t.status === "Completed").length;
        const pendingCount = allTasks.length - completedCount;

        const projectsWithOpenTasks = new Set(
          taskLists
            .filter((entry) => entry.tasks.some((t) => t.status !== "Completed"))
            .map((entry) => entry.projectId)
        );

        if (active) {
          setStats({
            totalProjects: projects.length,
            activeProjects: projectsWithOpenTasks.size,
            totalTasks: allTasks.length,
            completedTasks: completedCount,
            pendingTasks: pendingCount,
          });
          setRecentProjects(projects.slice(0, 5));
        }
      } catch (err) {
        if (active) {
          setError(err.message || "Failed to load dashboard statistics.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    fetchSummary();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="status-box">Loading dashboard metrics...</div>;
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Overview of your accessible projects and tasks.</p>
        </div>
        <Link to="/projects" className="btn btn-primary">
          Manage Projects
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="stats-grid">
        <div className="card stat-card">
          <span className="stat-label">Total Projects</span>
          <strong className="stat-value">{stats.totalProjects}</strong>
        </div>
        <div className="card stat-card">
          <span className="stat-label">Active Projects</span>
          <strong className="stat-value">{stats.activeProjects}</strong>
        </div>
        <div className="card stat-card">
          <span className="stat-label">Total Tasks</span>
          <strong className="stat-value">{stats.totalTasks}</strong>
        </div>
        <div className="card stat-card">
          <span className="stat-label">Completed Tasks</span>
          <strong className="stat-value">{stats.completedTasks}</strong>
        </div>
        <div className="card stat-card">
          <span className="stat-label">Pending Tasks</span>
          <strong className="stat-value">{stats.pendingTasks}</strong>
        </div>
      </div>

      <section className="card section-card">
        <div className="section-header">
          <h2>Your Projects</h2>
          <Link to="/projects">View all</Link>
        </div>
        {recentProjects.length === 0 ? (
          <p className="empty-state">No projects found yet. Create one to get started.</p>
        ) : (
          <ul className="list-clean">
            {recentProjects.map((project) => (
              <li key={project.id} className="list-row">
                <div>
                  <Link to={`/projects/${project.id}`} className="row-title">
                    {project.title}
                  </Link>
                  <p className="muted small">{project.description || "No description"}</p>
                </div>
                <Link to={`/projects/${project.id}`} className="btn btn-secondary btn-sm">
                  Open
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}