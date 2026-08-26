import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'
import DashboardLayout from './layouts/DashboardLayout'
import Landing from './pages/Landing'
import Dashboard from './pages/Dashboard'
import Detection from './pages/Detection'
import Investigation from './pages/Investigation'
import Attribution from './pages/Attribution'
import MaritimeMap from './pages/MaritimeMap'
import ImageryExplorer from './pages/ImageryExplorer'
import AISExplorer from './pages/AISExplorer'
import EvidencePage from './pages/EvidencePage'
import Alerts from './pages/Alerts'
import Reports from './pages/Reports'
import HistoricalIncidents from './pages/HistoricalIncidents'
import DataUpload from './pages/DataUpload'
import ModelPerformance from './pages/ModelPerformance'
import SystemMonitoring from './pages/SystemMonitoring'
import AdminPanel from './pages/AdminPanel'
import Settings from './pages/Settings'
import VesselDetail from './pages/VesselDetail'

function Protected() {
  const { user } = useAuth()
  return user ? <DashboardLayout /> : <Navigate to="/" replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route element={<Protected />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/detection" element={<Detection />} />
        <Route path="/incidents" element={<HistoricalIncidents />} />
        <Route path="/investigation/:id" element={<Investigation />} />
        <Route path="/attribution/:id" element={<Attribution />} />
        <Route path="/attribution" element={<Attribution />} />
        <Route path="/map" element={<MaritimeMap />} />
        <Route path="/imagery" element={<ImageryExplorer />} />
        <Route path="/ais" element={<AISExplorer />} />
        <Route path="/vessels/:vesselId" element={<VesselDetail />} />
        <Route path="/evidence/:id?" element={<EvidencePage />} />
        <Route path="/alerts" element={<Alerts />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/reports/:incidentId" element={<Reports />} />
        <Route path="/upload" element={<DataUpload />} />
        <Route path="/models" element={<ModelPerformance />} />
        <Route path="/system" element={<SystemMonitoring />} />
        <Route path="/admin" element={<AdminPanel />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
