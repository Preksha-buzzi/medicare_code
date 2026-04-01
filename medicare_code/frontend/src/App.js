import React, { useState, useEffect } from 'react';
import { 
  Home, Pill, History, MapPin, Bell, Stethoscope,
  CheckCircle, XCircle, Clock, Plus, Trash2, Calendar, Filter, X, AlertCircle, Upload, Check, X as CloseIcon, RotateCw 
} from 'lucide-react';
import Login from './components/Login';
import Register from './components/Register';
import ServerWaker from './components/ServerWaker';
import NotificationManager from './components/NotificationManager';

const API_URL = process.env.REACT_APP_BACKEND_URL || 'http://127.0.0.1:8000';

function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('login'); 
  const [activeTab, setActiveTab] = useState('home'); 
  const [medicines, setMedicines] = useState([]);
  const [logs, setLogs] = useState([]);
  const [serverReady, setServerReady] = useState(false);
  
  // Get Help State
  const [symptomQuery, setSymptomQuery] = useState('');
  const [adviceResults, setAdviceResults] = useState(null);
  const [loadingAdvice, setLoadingAdvice] = useState(false);

  // Modal & Notification States
  const [showAddModal, setShowAddModal] = useState(false);
  const [notifications, setNotifications] = useState([]); 
  const [unreadCount, setUnreadCount] = useState(0);

  // History Filter States
  const [historyFilter, setHistoryFilter] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Form State
  const [newMed, setNewMed] = useState({ 
    name: '', dosage: '', timings: ['09:00'], food: 'After Food',
    startDate: new Date().toISOString().split('T')[0], endDate: '',
    stock: 0, dailyIntake: 1, expiry: '', notes: ''
  });

  const [stats, setStats] = useState({ total: 0, upcoming: 0, taken: 0, missed: 0 });
  const [trackerTab, setTrackerTab] = useState('upcoming');

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      setUser(JSON.parse(storedUser));
      setView('app');
    }
  }, []);

  useEffect(() => {
    if (view === 'app' && serverReady) {
      fetchData();
    }
  }, [view, serverReady]);

  const handleNewAlert = (alertData) => {
    setNotifications(prev => [alertData, ...prev]);
    setUnreadCount(prev => prev + 1);
  };

  const fetchData = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const medRes = await fetch(`${API_URL}/api/medicines`, { headers: { 'Authorization': `Bearer ${token}` } });
      const medData = await medRes.json();
      setMedicines(medData);
      
      const logRes = await fetch(`${API_URL}/api/medicines/logs`, { headers: { 'Authorization': `Bearer ${token}` } });
      const logData = await logRes.json();
      setLogs(logData);
      
      calculateDashboardStats(medData, logData);
    } catch (err) { console.error(err); }
  };

  const calculateDashboardStats = (meds, logs) => {
    const today = new Date().toDateString();
    const takenCount = logs.filter(l => new Date(l.logged_at).toDateString() === today && l.action === 'taken').length;
    const missedCount = logs.filter(l => new Date(l.logged_at).toDateString() === today && l.action === 'missed').length;
    let totalScheduled = 0;
    meds.forEach(m => totalScheduled += m.times.length);
    const upcoming = Math.max(0, totalScheduled - takenCount - missedCount);
    setStats({ total: meds.length, upcoming, taken: takenCount, missed: missedCount });
  };

  // --- NEW: LOG MEDICINE ACTION (Take/Miss/Snooze) ---
  const handleLogAction = async (medId, medName, time, action) => {
    const token = localStorage.getItem('token');
    
    // Optimistic Update (Update UI immediately)
    const newLog = {
        medicine_id: medId,
        medicine_name: medName,
        scheduled_time: time,
        action: action,
        logged_at: new Date().toISOString()
    };
    setLogs(prev => [newLog, ...prev]);

    try {
        await fetch(`${API_URL}/api/medicines/logs`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({
                medicine_id: medId,
                medicine_name: medName,
                scheduled_time: time,
                action: action,
                snoozed_for: action === 'snoozed' ? 10 : 0
            })
        });
        fetchData(); // Refresh to be sure
    } catch (err) {
        console.error("Failed to log action");
    }
  };

  // --- GET HELP LOGIC ---
  const handleGetHelp = async (e) => {
    e.preventDefault();
    setLoadingAdvice(true);
    const token = localStorage.getItem('token');
    try {
        const res = await fetch(`${API_URL}/api/get-help`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ symptoms: symptomQuery })
        });
        const data = await res.json();
        setAdviceResults(data);
    } catch (err) {
        alert("Failed to get advice");
    } finally {
        setLoadingAdvice(false);
    }
  };

  // --- TRACKER LOGIC ---
  const getTrackerData = () => {
    const today = new Date().toDateString();
    
    // Sort logic
    if (trackerTab === 'upcoming') {
      let upcomingList = [];
      medicines.forEach(med => {
        med.times.forEach(time => {
          const isLogged = logs.some(l => l.medicine_id === med.id && l.scheduled_time === time && new Date(l.logged_at).toDateString() === today);
          if (!isLogged) upcomingList.push({ ...med, time });
        });
      });
      return upcomingList.sort((a,b) => a.time.localeCompare(b.time));
    }
    
    // Filter logs for Taken/Missed/Snoozed
    if (trackerTab === 'taken') return logs.filter(l => new Date(l.logged_at).toDateString() === today && l.action === 'taken');
    if (trackerTab === 'missed') return logs.filter(l => new Date(l.logged_at).toDateString() === today && l.action === 'missed');
    if (trackerTab === 'snoozed') return logs.filter(l => new Date(l.logged_at).toDateString() === today && l.action === 'snoozed');
    return [];
  };

  const getFilteredLogs = () => {
    return logs.filter(log => {
      const logDate = new Date(log.logged_at);
      const start = startDate ? new Date(startDate) : null;
      const end = endDate ? new Date(endDate) : null;
      if (historyFilter !== 'All' && log.action.toLowerCase() !== historyFilter.toLowerCase()) return false;
      if (start && logDate < start) return false;
      if (end) { end.setHours(23, 59, 59); if (logDate > end) return false; }
      return true;
    });
  };

  const groupLogsByDate = (filteredLogs) => {
    const groups = {};
    filteredLogs.forEach(log => {
      const dateStr = new Date(log.logged_at).toLocaleDateString();
      if (!groups[dateStr]) groups[dateStr] = [];
      groups[dateStr].push(log);
    });
    return groups;
  };

  const trackerData = getTrackerData();
  const filteredLogs = getFilteredLogs();
  const groupedLogs = groupLogsByDate(filteredLogs);
  const historyStats = {
    total: filteredLogs.length,
    taken: filteredLogs.filter(l => l.action === 'taken').length,
    missed: filteredLogs.filter(l => l.action === 'missed').length,
    snoozed: filteredLogs.filter(l => l.action === 'snoozed').length
  };

  const addTimingField = () => { setNewMed({ ...newMed, timings: [...newMed.timings, ''] }); };
  const updateTiming = (index, value) => { const updatedTimings = [...newMed.timings]; updatedTimings[index] = value; setNewMed({ ...newMed, timings: updatedTimings }); };

  const handleAddMedicine = async (e) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    const payload = {
      name: newMed.name, dosage: newMed.dosage, frequency: "daily",
      times: newMed.timings.filter(t => t !== ''),
      start_date: newMed.startDate, end_date: newMed.endDate,
      stock: parseInt(newMed.stock), daily_intake: parseInt(newMed.dailyIntake),
      expiry_date: newMed.expiry, food_timing: newMed.food, notes: newMed.notes
    };
    await fetch(`${API_URL}/api/medicines`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(payload) });
    setShowAddModal(false); fetchData();
  };

  const handleDeleteMedicine = async (id) => {
    if(!window.confirm("Delete this medicine?")) return;
    await fetch(`${API_URL}/api/medicines/${id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` } });
    fetchData();
  };

  const openPharmacyMap = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        window.open(`https://www.google.com/maps/search/pharmacies/@${pos.coords.latitude},${pos.coords.longitude},15z`, '_blank');
      });
    } else { alert("Location needed"); }
  };

  // --- UI COMPONENTS ---
  const Sidebar = () => (
    <div className="w-64 bg-white border-r h-screen fixed left-0 top-0 hidden md:flex flex-col z-10">
      <div className="p-6 flex items-center gap-2 border-b">
        <Pill className="text-blue-600 h-8 w-8" />
        <span className="text-xl font-bold text-slate-800">MediCare</span>
      </div>
      <nav className="flex-1 p-4 space-y-2">
        <SidebarItem id="home" icon={<Home size={20} />} label="Home" />
        <SidebarItem id="notifications" icon={<Bell size={20} />} label="Notifications" badge={unreadCount} />
        <SidebarItem id="medicines" icon={<Pill size={20} />} label="My Medicines" />
        <SidebarItem id="get-help" icon={<Stethoscope size={20} />} label="Get Help" />
        <SidebarItem id="tracker" icon={<Clock size={20} />} label="Tracker" />
        <SidebarItem id="history" icon={<History size={20} />} label="History" />
        <SidebarItem id="pharmacy" icon={<MapPin size={20} />} label="Pharmacy" />
      </nav>
      <div className="p-4 border-t">
        <button onClick={() => { localStorage.clear(); setUser(null); setView('login'); }} className="w-full text-left px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg">Logout</button>
      </div>
    </div>
  );

  const SidebarItem = ({ id, icon, label, badge }) => (
    <button onClick={() => { setActiveTab(id); if(id === 'notifications') setUnreadCount(0); }} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition relative ${activeTab === id ? 'bg-blue-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-100'}`}>
      {icon} <span className="font-medium">{label}</span>
      {badge > 0 && <span className="absolute right-4 bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">{badge}</span>}
    </button>
  );

  const StatCard = ({ label, value, color, icon }) => (
    <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 flex-1">
      <div className="flex justify-between items-start">
        <div>
          <p className="text-slate-500 text-sm font-medium mb-1">{label}</p>
          <h3 className={`text-2xl font-bold ${color}`}>{value}</h3>
        </div>
        {icon}
      </div>
    </div>
  );

  if (!serverReady) return <ServerWaker onAwake={() => setServerReady(true)} />;
  if (view === 'login') return <Login onLoginSuccess={() => { setView('app'); fetchData(); }} onSwitchToRegister={() => setView('register')} />;
  if (view === 'register') return <Register onLoginSuccess={() => { setView('app'); fetchData(); }} onSwitchToLogin={() => setView('login')} />;

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <NotificationManager medicines={medicines} onAlert={handleNewAlert} />
      <Sidebar />
      <div className="flex-1 md:ml-64 p-8 overflow-y-auto">
        
        {/* HEADER */}
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-2xl font-bold text-slate-800 capitalize">{activeTab.replace('-', ' ')}</h1>
          <div className="bg-white p-2 rounded-full shadow-sm relative"><Bell size={20} className="text-slate-600"/>{unreadCount > 0 && <span className="absolute top-0 right-0 h-2 w-2 bg-red-500 rounded-full"></span>}</div>
        </div>

        {/* --- VIEW: GET HELP --- */}
        {activeTab === 'get-help' && (
            <div className="max-w-3xl mx-auto">
                <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-100 text-center mb-6">
                    <Stethoscope className="h-16 w-16 text-blue-600 mx-auto mb-4" />
                    <h2 className="text-2xl font-bold text-slate-800 mb-2">How are you feeling today?</h2>
                    <p className="text-slate-500 mb-6">Describe your symptoms (e.g. fever, headache, cold) and we will suggest common medicines.</p>
                    <form onSubmit={handleGetHelp} className="flex gap-2 max-w-md mx-auto"><input className="flex-1 p-3 border rounded-lg" placeholder="Type symptoms here..." value={symptomQuery} onChange={(e) => setSymptomQuery(e.target.value)} required /><button type="submit" className="bg-blue-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-blue-700">{loadingAdvice ? 'Searching...' : 'Get Help'}</button></form>
                </div>
                {adviceResults && (<div className="space-y-4">{adviceResults.found ? (adviceResults.results.map((item, idx) => (<div key={idx} className="bg-white p-6 rounded-xl shadow-sm border-l-4 border-blue-500"><h3 className="text-lg font-bold text-slate-800 mb-2">{item.symptom}</h3><div className="mb-3"><span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Suggested Medicines</span><div className="flex gap-2 mt-1">{item.medicines.map((med, i) => (<span key={i} className="bg-blue-50 text-blue-700 px-3 py-1 rounded-full text-sm font-medium">{med}</span>))}</div></div><div><span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Advice</span><p className="text-slate-700 mt-1">{item.advice}</p></div></div>))) : (<div className="bg-amber-50 p-6 rounded-xl border border-amber-200 text-center text-amber-800"><AlertCircle className="mx-auto h-8 w-8 mb-2"/><p>{adviceResults.message}</p></div>)}</div>)}
            </div>
        )}

        {/* --- VIEW: HOME (WITH ACTION BUTTONS) --- */}
        {activeTab === 'home' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <StatCard label="Total Medicines" value={stats.total} color="text-blue-600" icon={<Pill className="text-blue-200"/>}/>
              <StatCard label="Upcoming" value={stats.upcoming} color="text-amber-600" icon={<Clock className="text-amber-200"/>}/>
              <StatCard label="Taken" value={stats.taken} color="text-green-600" icon={<CheckCircle className="text-green-200"/>}/>
              <StatCard label="Missed" value={stats.missed} color="text-red-600" icon={<XCircle className="text-red-200"/>}/>
            </div>
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-lg font-bold">Today's Medicines</h2>
                    <button onClick={() => { setActiveTab('medicines'); setShowAddModal(true); }} className="bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center gap-2">+ Add Medicine</button>
                </div>
                {/* UPCOMING MEDICINES ON HOME */}
                {getTrackerData().length === 0 ? <p className="text-slate-400 italic">No upcoming medicines for today.</p> : getTrackerData().map(med => (
                    <div key={med.id + med.time} className="flex justify-between items-center p-4 border rounded-lg mb-3">
                        <div><h3 className="font-bold">{med.name}</h3><p className="text-sm text-slate-500">{med.dosage} • {med.time}</p></div>
                        
                        <div className="flex gap-2">
                            {/* ACTION BUTTONS */}
                            <button onClick={() => handleLogAction(med.id, med.name, med.time, 'taken')} className="bg-green-100 text-green-700 p-2 rounded-full hover:bg-green-200" title="Take">
                                <Check size={20} />
                            </button>
                            <button onClick={() => handleLogAction(med.id, med.name, med.time, 'snoozed')} className="bg-amber-100 text-amber-700 p-2 rounded-full hover:bg-amber-200" title="Snooze">
                                <RotateCw size={20} />
                            </button>
                            <button onClick={() => handleLogAction(med.id, med.name, med.time, 'missed')} className="bg-red-100 text-red-700 p-2 rounded-full hover:bg-red-200" title="Skip">
                                <CloseIcon size={20} />
                            </button>
                        </div>
                    </div>
                ))}
            </div>
          </div>
        )}

        {/* --- VIEW: TRACKER (WITH ACTION BUTTONS) --- */}
        {activeTab === 'tracker' && (
          <div className="bg-white rounded-xl shadow-sm border border-slate-100 min-h-[500px]">
            <div className="p-6 border-b">
                <h2 className="text-2xl font-bold text-slate-800">Medicine Tracker</h2>
                <div className="flex bg-slate-100 p-1 rounded-lg mt-6">
                    {['upcoming', 'taken', 'missed', 'snoozed'].map(tab => (
                        <button key={tab} onClick={() => setTrackerTab(tab)} className={`flex-1 py-2 text-sm font-medium rounded-md capitalize transition ${trackerTab === tab ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{tab}</button>
                    ))}
                </div>
            </div>
            <div className="p-6">
                {trackerData.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-slate-400"><Clock size={48} className="mb-4 opacity-20" /><p className="text-lg font-medium">No {trackerTab} medicines</p></div>
                ) : (
                    <div className="space-y-4">{trackerData.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between p-4 border rounded-lg hover:bg-slate-50">
                            <div><h3 className="font-bold text-slate-800">{item.name || item.medicine_name}</h3><p className="text-sm text-slate-500">{item.dosage ? `${item.dosage} • ` : ''} Scheduled: {item.time || item.scheduled_time}</p></div>
                            
                            {trackerTab === 'upcoming' ? (
                                <div className="flex gap-2">
                                    <button onClick={() => handleLogAction(item.id, item.name, item.time, 'taken')} className="bg-green-100 text-green-700 p-2 rounded-full hover:bg-green-200" title="Take"><Check size={20} /></button>
                                    <button onClick={() => handleLogAction(item.id, item.name, item.time, 'snoozed')} className="bg-amber-100 text-amber-700 p-2 rounded-full hover:bg-amber-200" title="Snooze"><RotateCw size={20} /></button>
                                    <button onClick={() => handleLogAction(item.id, item.name, item.time, 'missed')} className="bg-red-100 text-red-700 p-2 rounded-full hover:bg-red-200" title="Skip"><CloseIcon size={20} /></button>
                                </div>
                            ) : (
                                <span className={`px-3 py-1 rounded-full text-xs font-bold capitalize ${trackerTab === 'taken' ? 'bg-green-100 text-green-700' : trackerTab === 'missed' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>{trackerTab}</span>
                            )}
                        </div>
                    ))}</div>
                )}
            </div>
          </div>
        )}

        {/* --- VIEW: NOTIFICATIONS --- */}
        {activeTab === 'notifications' && (
            <div className="bg-white p-6 rounded-xl shadow-sm space-y-4">
                <h2 className="text-lg font-bold mb-4">Recent Alerts</h2>
                {notifications.length === 0 ? <p className="text-slate-400">No new alerts.</p> : notifications.map(n => (
                    <div key={n.id} className="p-4 bg-amber-50 border-l-4 border-amber-500 flex justify-between">
                        <div><h3 className="font-bold">Time to take {n.name}</h3><p className="text-sm">{n.dosage}</p></div><span className="font-mono font-bold">{n.time}</span>
                    </div>
                ))}
            </div>
        )}

        {/* --- VIEW: MY MEDICINES --- */}
        {activeTab === 'medicines' && (
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
            <div className="flex justify-between mb-6"><h2 className="font-bold text-lg">My Medicines</h2><button onClick={() => setShowAddModal(true)} className="bg-blue-600 text-white px-4 py-2 rounded-lg">+ Add New</button></div>
            <div className="grid gap-4">
                {medicines.map((med) => (
                    <div key={med.id} className="p-4 border rounded-lg flex justify-between items-start hover:bg-slate-50">
                        <div><h3 className="font-bold text-lg text-slate-800">{med.name}</h3><div className="text-sm text-slate-500 space-y-1 mt-1"><p>Dosage: {med.dosage}</p><p>Timings: {med.times.join(', ')}</p><p>Stock: {med.stock} tablets • Expires: {med.expiry_date || 'N/A'}</p></div></div>
                        <div className="flex gap-2"><button onClick={() => handleDeleteMedicine(med.id)} className="p-2 text-slate-400 hover:text-red-600 rounded bg-white border"><Trash2 size={18}/></button></div>
                    </div>
                ))}
            </div>
          </div>
        )}

        {/* --- VIEW: HISTORY --- */}
        {activeTab === 'history' && (
          <div className="space-y-6">
            <div className="flex justify-between items-end">
                <div><h2 className="text-2xl font-bold text-slate-800">Medicine History</h2><p className="text-slate-500">View your complete medicine intake history</p></div>
            </div>
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select className="w-full p-2 border rounded-lg" value={historyFilter} onChange={(e) => setHistoryFilter(e.target.value)}><option>All</option><option>Taken</option><option>Missed</option><option>Snoozed</option></select></div>
                <div><label className="block text-sm font-medium text-slate-700 mb-1">Start Date</label><input type="date" className="w-full p-2 border rounded-lg" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></div>
                <div><label className="block text-sm font-medium text-slate-700 mb-1">End Date</label><input type="date" className="w-full p-2 border rounded-lg" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></div>
                <button onClick={() => { setHistoryFilter('All'); setStartDate(''); setEndDate(''); }} className="p-2 border rounded-lg hover:bg-slate-50 flex items-center justify-center gap-2 text-slate-600"><X size={16}/> Clear Filters</button>
            </div>
            <div className="flex gap-4">
                <StatCard label="Total Logs" value={historyStats.total} color="text-slate-800" />
                <StatCard label="Taken" value={historyStats.taken} color="text-green-600" />
                <StatCard label="Missed" value={historyStats.missed} color="text-red-600" />
                <StatCard label="Snoozed" value={historyStats.snoozed} color="text-amber-500" />
            </div>
            <div className="space-y-6">{Object.keys(groupedLogs).length === 0 ? <div className="text-center py-10 text-slate-400">No logs found.</div> : Object.keys(groupedLogs).sort((a,b) => new Date(b) - new Date(a)).map(date => (<div key={date}><h3 className="flex items-center gap-2 font-bold text-slate-600 mb-3"><Calendar size={16}/> {date}</h3><div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">{groupedLogs[date].map((log, index) => (<div key={index} className="p-4 border-b last:border-0 flex justify-between items-center hover:bg-slate-50"><div><h4 className="font-bold text-slate-800">{log.medicine_name}</h4><p className="text-sm text-slate-500">{log.scheduled_time}</p></div><span className={`px-3 py-1 rounded-full text-xs font-bold ${log.action === 'taken' ? 'bg-green-100 text-green-700' : log.action === 'missed' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>{log.action.toUpperCase()}</span></div>))}</div></div>))}</div>
          </div>
        )}

        {/* --- VIEW: PHARMACY --- */}
        {activeTab === 'pharmacy' && (
            <div className="bg-white p-12 rounded-xl text-center shadow-sm"><MapPin className="h-12 w-12 text-blue-600 mx-auto mb-4"/><h2 className="text-2xl font-bold mb-2">Find Pharmacies</h2><button onClick={openPharmacyMap} className="bg-slate-900 text-white px-6 py-3 rounded-lg mt-4">Search Near Me</button></div>
        )}
      </div>

      {/* --- ADD MEDICINE MODAL (DETAILED) --- */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b flex justify-between items-center"><h2 className="text-xl font-bold">Add New Medicine</h2><button onClick={() => setShowAddModal(false)}><XCircle className="text-slate-400 hover:text-slate-600"/></button></div>
            <form onSubmit={handleAddMedicine} className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div><label className="block text-sm font-medium text-slate-700 mb-1">Medicine Name *</label><input className="w-full p-2 border rounded" required value={newMed.name} onChange={e => setNewMed({...newMed, name: e.target.value})} placeholder="e.g. Paracetamol" /></div><div><label className="block text-sm font-medium text-slate-700 mb-1">Dosage *</label><input className="w-full p-2 border rounded" required value={newMed.dosage} onChange={e => setNewMed({...newMed, dosage: e.target.value})} placeholder="e.g. 500mg" /></div></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Timings *</label><div className="flex flex-wrap gap-2">{newMed.timings.map((time, idx) => (<input key={idx} type="time" className="p-2 border rounded" value={time} onChange={e => updateTiming(idx, e.target.value)} />))}<button type="button" onClick={addTimingField} className="px-3 py-2 border rounded bg-slate-50 text-sm font-medium">+ Add Time</button></div></div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div><label className="block text-sm font-medium text-slate-700 mb-1">Stock Quantity</label><input type="number" className="w-full p-2 border rounded" value={newMed.stock} onChange={e => setNewMed({...newMed, stock: e.target.value})} /></div><div><label className="block text-sm font-medium text-slate-700 mb-1">Expiry Date</label><input type="date" className="w-full p-2 border rounded" value={newMed.expiry} onChange={e => setNewMed({...newMed, expiry: e.target.value})} /></div></div>
              <div className="pt-4 flex gap-3"><button type="button" onClick={() => setShowAddModal(false)} className="flex-1 px-4 py-3 border rounded-lg hover:bg-slate-50 font-medium">Cancel</button><button type="submit" className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-bold">Add Medicine</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;