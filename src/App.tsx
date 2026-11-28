import React, { useCallback, useEffect, useState } from 'react';
import { Sidebar, type NavPageId } from './components/Sidebar';
import {
  fetchAttendanceHistory,
  fetchIngestionLogs,
  fetchMarksHistory,
  fetchMe,
  fetchOverallSummary,
  fetchSubjectSummary,
  logout,
} from './lib/api';
import type {
  AssessmentMark,
  AttendanceRecord,
  AuthSession,
  IngestionLog,
  StudentOverallSummary,
  StudentSubjectSummary,
} from './types';
import { AuthLogin } from './views/AuthLogin';
import { AtRiskMl } from './views/faculty/AtRiskMl';
import { FacultyOverview } from './views/faculty/Overview';
import { FacultyReports } from './views/faculty/Reports';
import { SubjectAnalytics } from './views/faculty/SubjectAnalytics';
import { UploadSync } from './views/faculty/UploadSync';
import { MentorChat } from './views/student/MentorChat';
import { MyDashboard } from './views/student/MyDashboard';
import { MyReport } from './views/student/MyReport';
import { MySubjects } from './views/student/MySubjects';

export function App() {
  const [auth, setAuth] = useState<AuthSession | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activePage, setActivePage] = useState<NavPageId>('faculty-overview');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [overallData, setOverallData] = useState<StudentOverallSummary[]>([]);
  const [subjectData, setSubjectData] = useState<StudentSubjectSummary[]>([]);
  const [attendanceData, setAttendanceData] = useState<AttendanceRecord[]>([]);
  const [marksData, setMarksData] = useState<AssessmentMark[]>([]);
  const [ingestionLogs, setIngestionLogs] = useState<IngestionLog[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const loadWorkspaceData = useCallback(async (session: AuthSession) => {
    setLoadingData(true);
    try {
      const isFaculty = session.role === 'faculty' || session.role === 'admin';
      const [overall, subj, att, mks, logs] = await Promise.all([
        fetchOverallSummary(),
        fetchSubjectSummary(),
        fetchAttendanceHistory(),
        fetchMarksHistory(),
        isFaculty ? fetchIngestionLogs() : Promise.resolve([]),
      ]);
      setOverallData(overall);
      setSubjectData(subj);
      setAttendanceData(att);
      setMarksData(mks);
      setIngestionLogs(logs);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    fetchMe().then((session) => {
      if (session) {
        setAuth(session);
        setActivePage(
          session.role === 'faculty' || session.role === 'admin'
            ? 'faculty-overview'
            : 'student-dashboard',
        );
        loadWorkspaceData(session);
      }
      setCheckingAuth(false);
    });
  }, [loadWorkspaceData]);

  function handleLogin(session: AuthSession) {
    setAuth(session);
    setActivePage(
      session.role === 'faculty' || session.role === 'admin'
        ? 'faculty-overview'
        : 'student-dashboard',
    );
    loadWorkspaceData(session);
  }

  async function handleLogout() {
    await logout();
    setAuth(null);
    setOverallData([]);
    setSubjectData([]);
    setAttendanceData([]);
    setMarksData([]);
    setIngestionLogs([]);
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-400 text-sm">
        Loading AcadAlert workspace...
      </div>
    );
  }

  if (!auth) {
    return <AuthLogin onLogin={handleLogin} />;
  }

  const refreshData = () => loadWorkspaceData(auth);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      <Sidebar
        auth={auth}
        activePage={activePage}
        onNavigate={setActivePage}
        onLogout={handleLogout}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />

      <main className="flex-1 px-4 sm:px-8 py-6 lg:py-8 max-w-7xl w-full mx-auto">
        {loadingData && overallData.length === 0 ? (
          <div className="glass-panel text-slate-300 text-sm">
            Hydrating academic metrics...
          </div>
        ) : (
          <div key={activePage} className="page-enter">
            {activePage === 'faculty-overview' && (
              <FacultyOverview
                auth={auth}
                overallData={overallData}
                subjectData={subjectData}
                onDataUpdated={refreshData}
              />
            )}
            {activePage === 'faculty-subjects' && (
              <SubjectAnalytics subjectData={subjectData} />
            )}
            {activePage === 'faculty-ml' && (
              <AtRiskMl overallData={overallData} onDataUpdated={refreshData} />
            )}
            {activePage === 'faculty-sync' && (
              <UploadSync ingestionLogs={ingestionLogs} onDataUpdated={refreshData} />
            )}
            {activePage === 'faculty-reports' && (
              <FacultyReports overallData={overallData} subjectData={subjectData} />
            )}
            {activePage === 'student-dashboard' && (
              <MyDashboard
                auth={auth}
                overallData={overallData}
                subjectData={subjectData}
                onOpenMentor={() => setActivePage('student-mentor')}
              />
            )}
            {activePage === 'student-subjects' && (
              <MySubjects
                subjectData={subjectData}
                attendanceData={attendanceData}
                marksData={marksData}
              />
            )}
            {activePage === 'student-mentor' && (
              <MentorChat
                auth={auth}
                overallData={overallData}
                subjectData={subjectData}
              />
            )}
            {activePage === 'student-report' && (
              <MyReport
                auth={auth}
                overallData={overallData}
                subjectData={subjectData}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
