import { useEffect, useRef } from 'react';
import { LocalNotifications } from '@capacitor/local-notifications';

const API_URL = process.env.REACT_APP_BACKEND_URL || 'http://127.0.0.1:8000';

export default function NotificationManager({ medicines, onAlert }) {
  const scheduledRef = useRef(new Set()); 

  useEffect(() => {
    // 1. Request Permission on startup
    const requestPermissions = async () => {
      const result = await LocalNotifications.requestPermissions();
      if (result.display !== 'granted') {
        console.log("Notification permission denied");
      }
    };
    requestPermissions();
  }, []);

  useEffect(() => {
    if (!medicines || medicines.length === 0) return;

    const scheduleReminders = async () => {
      const now = new Date();
      const todayDate = now.toDateString();
      const currentTime = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

      medicines.forEach(async (med) => {
        if (med.times) {
          med.times.forEach(async (time) => {
            // Unique ID for the schedule
            const uniqueKey = `${med.id}-${time}-${todayDate}`;

            // If we haven't scheduled this one yet...
            if (!scheduledRef.current.has(uniqueKey)) {
              
              // Calculate EXACT time for the notification
              const [hours, minutes] = time.split(':');
              const scheduleDate = new Date();
              scheduleDate.setHours(parseInt(hours), parseInt(minutes), 0);

              // Only schedule if the time is in the FUTURE
              if (scheduleDate > new Date()) {
                
                // --- THIS IS THE MAGIC PART ---
                // It tells the System (Android/Windows) to wake up at this time
                await LocalNotifications.schedule({
                  notifications: [
                    {
                      title: "Time to take Medicine!",
                      body: `Take ${med.name} (${med.dosage})`,
                      id: Math.floor(Math.random() * 100000),
                      schedule: { at: scheduleDate },
                      sound: null,
                      attachments: null,
                      actionTypeId: "",
                      extra: null
                    }
                  ]
                });

                console.log(`Scheduled ${med.name} for ${time}`);
                scheduledRef.current.add(uniqueKey);
                
                // Also trigger your sidebar alert for visual
                onAlert({
                  id: Date.now(),
                  medicineId: med.id,
                  name: med.name,
                  dosage: med.dosage,
                  time: time,
                  date: todayDate,
                  status: 'pending'
                });
              }
            }
          });
        }
      });
    };

    const interval = setInterval(scheduleReminders, 10000);
    return () => clearInterval(interval);
  }, [medicines, onAlert]);

  return null;
}