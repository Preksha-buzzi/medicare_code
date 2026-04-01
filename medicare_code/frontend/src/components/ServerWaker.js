import React, { useEffect, useState } from 'react';

const API_URL = process.env.REACT_APP_BACKEND_URL || 'https://dose-notify.preview.emergentagent.com';

export default function ServerWaker({ onAwake }) {
  const [status, setStatus] = useState('sleeping');

  useEffect(() => {
    const wakeUp = async () => {
      try {
        const res = await fetch(`${API_URL}/`); // Pings the root of your server
        if (res.ok) {
          setStatus('awake');
          if (onAwake) onAwake();
        } else {
          throw new Error('Server not ready');
        }
      } catch (e) {
        console.log("Waking server...");
        setTimeout(wakeUp, 2000); // Retry every 2 seconds
      }
    };
    wakeUp();
  }, [onAwake]);

  if (status === 'awake') return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
      <h2 className="text-xl font-bold text-gray-800">Starting MediCare Server...</h2>
      <p className="text-gray-500">Please wait, this can take about 30 seconds.</p>
    </div>
  );
}