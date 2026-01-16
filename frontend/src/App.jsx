import React, { useState, useEffect } from 'react';
import { RefreshCw, Send, Download, Cpu, HardDrive, Thermometer, Activity } from 'lucide-react';

const API_BASE = 'http://172.20.10.2:8080';

export default function App() {
  const [agents, setAgents] = useState([]);
  const [jobs, setJobs] = useState({});
  const [dockerfile, setDockerfile] = useState(`FROM python:3.9-slim
RUN echo "Hello from GPU cluster!"
RUN python3 -c "print('Python is working!')"
CMD ["echo", "Job completed successfully"]`);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(false);

  const fetchAgents = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/agents`);
      const data = await res.json();
      setAgents(data);
    } catch (err) {
      console.error('Failed to fetch agents:', err);
    } finally {
      setLoading(false);
    }
  };

  const submitJob = async () => {
    if (!dockerfile.trim()) {
      alert('Please enter a Dockerfile');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dockerfile })
      });

      if (!res.ok) {
        const err = await res.json();
        alert(err.error || 'Failed to submit job');
        return;
      }

      const data = await res.json();
      setJobs(prev => ({
        ...prev,
        [data.jobId]: { jobId: data.jobId, agentId: data.agentId, status: 'running', logs: '' }
      }));

      // Poll for result
      pollJobResult(data.jobId);
    } catch (err) {
      console.error('Failed to submit job:', err);
      alert('Failed to submit job');
    } finally {
      setSubmitting(false);
    }
  };

  const pollJobResult = async (jobId) => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/jobs/${jobId}`);
        const data = await res.json();
        
        setJobs(prev => ({
          ...prev,
          [jobId]: data
        }));

        if (data.status === 'success' || data.status === 'failure') {
          clearInterval(interval);
          fetchAgents(); // Refresh agents to show idle status
        }
      } catch (err) {
        console.error('Failed to fetch job:', err);
      }
    }, 2000);
  };

  const downloadLogs = (jobId) => {
    const job = jobs[jobId];
    if (!job || !job.logs) return;

    const blob = new Blob([job.logs], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `job-${jobId}-logs.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    fetchAgents();
    const interval = setInterval(fetchAgents, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
            GPU Cluster Dashboard
          </h1>
          <p className="text-slate-400">Monitor agents, submit jobs, and view results</p>
        </div>

        {/* Agents Section */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-2xl font-semibold flex items-center gap-2">
              <Cpu className="w-6 h-6 text-blue-400" />
              Connected Agents
            </h2>
            <button
              onClick={fetchAgents}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {agents.length === 0 ? (
            <div className="bg-slate-800 rounded-lg p-8 text-center text-slate-400">
              No agents connected
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {agents.map(agent => (
                <div key={agent.agentId} className="bg-slate-800 rounded-lg p-6 border border-slate-700">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-mono text-lg">{agent.agentId}</h3>
                    <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                      agent.status === 'idle' 
                        ? 'bg-green-500/20 text-green-400 border border-green-500/30' 
                        : 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30'
                    }`}>
                      {agent.status}
                    </span>
                  </div>

                  {/* System Info */}
                  {agent.system && (
                    <div className="mb-4 space-y-2 text-sm">
                      <div className="flex items-center gap-2 text-slate-300">
                        <Cpu className="w-4 h-4" />
                        {agent.system.cpuModel?.substring(0, 40)}...
                      </div>
                      <div className="flex items-center gap-2 text-slate-300">
                        <HardDrive className="w-4 h-4" />
                        {agent.system.freeMemoryMB}MB / {agent.system.totalMemoryMB}MB free
                      </div>
                    </div>
                  )}

                  {/* GPUs */}
                  {agent.gpus && agent.gpus.length > 0 ? (
                    <div className="space-y-3">
                      <h4 className="text-sm font-semibold text-slate-400 uppercase">GPUs</h4>
                      {agent.gpus.map((gpu, idx) => (
                        <div key={idx} className="bg-slate-700/50 rounded p-3 space-y-2">
                          <div className="font-medium text-blue-300">{gpu.name}</div>
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-slate-400">Memory:</span>
                              <div className="font-mono text-slate-200">
                                {gpu.memUsed}MB / {gpu.memTotal}MB
                              </div>
                            </div>
                            <div>
                              <span className="text-slate-400">Utilization:</span>
                              <div className="flex items-center gap-1">
                                <Activity className="w-3 h-3" />
                                <span className="font-mono text-slate-200">{gpu.util}%</span>
                              </div>
                            </div>
                            <div>
                              <span className="text-slate-400">Temp:</span>
                              <div className="flex items-center gap-1">
                                <Thermometer className="w-3 h-3" />
                                <span className="font-mono text-slate-200">{gpu.temp}°C</span>
                              </div>
                            </div>
                            <div>
                              <span className="text-slate-400">Mem Util:</span>
                              <div className="font-mono text-slate-200">{gpu.utilization}%</div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-sm text-slate-500">No GPU info available</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Job Submission */}
        <div className="mb-8">
          <h2 className="text-2xl font-semibold mb-4 flex items-center gap-2">
            <Send className="w-6 h-6 text-purple-400" />
            Submit Job
          </h2>
          <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Dockerfile
            </label>
            <textarea
              value={dockerfile}
              onChange={(e) => setDockerfile(e.target.value)}
              className="w-full h-48 bg-slate-900 border border-slate-600 rounded-lg p-4 font-mono text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Enter your Dockerfile content..."
            />
            <button
              onClick={submitJob}
              disabled={submitting || agents.filter(a => a.status === 'idle').length === 0}
              className="mt-4 px-6 py-3 bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-600 hover:to-purple-600 rounded-lg font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? 'Submitting...' : 'Submit Job'}
            </button>
            {agents.filter(a => a.status === 'idle').length === 0 && (
              <p className="mt-2 text-sm text-yellow-400">No idle agents available</p>
            )}
          </div>
        </div>

        {/* Jobs Section */}
        <div>
          <h2 className="text-2xl font-semibold mb-4 flex items-center gap-2">
            <Activity className="w-6 h-6 text-green-400" />
            Jobs
          </h2>
          {Object.keys(jobs).length === 0 ? (
            <div className="bg-slate-800 rounded-lg p-8 text-center text-slate-400">
              No jobs submitted yet
            </div>
          ) : (
            <div className="space-y-4">
              {Object.values(jobs).reverse().map(job => (
                <div key={job.jobId} className="bg-slate-800 rounded-lg p-6 border border-slate-700">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <div className="font-mono text-sm text-slate-400">Job ID: {job.jobId}</div>
                      <div className="font-mono text-sm text-slate-400">Agent: {job.agentId}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                        job.status === 'success' 
                          ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                          : job.status === 'failure'
                          ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                          : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                      }`}>
                        {job.status}
                      </span>
                      {job.logs && (
                        <button
                          onClick={() => downloadLogs(job.jobId)}
                          className="flex items-center gap-2 px-3 py-1 bg-slate-700 hover:bg-slate-600 rounded transition-colors"
                        >
                          <Download className="w-4 h-4" />
                          Download Logs
                        </button>
                      )}
                    </div>
                  </div>
                  {job.logs && (
                    <div className="bg-slate-900 rounded p-4 max-h-64 overflow-y-auto">
                      <pre className="text-xs text-slate-300 whitespace-pre-wrap font-mono">
                        {job.logs}
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}