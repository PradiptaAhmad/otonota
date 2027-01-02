import { useState } from 'react';
import { CalendarDays, Plus } from 'lucide-react';

export function DashboardHeading({ name, onRestock }: { name: string; onRestock: (() => void) | null }) {
  const [now] = useState(() => new Date());
  const timeZone = 'Asia/Jakarta';
  const hour = Number(now.toLocaleString('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }));
  const period =
    hour < 4 ? 'malam' : hour < 11 ? 'pagi' : hour < 15 ? 'siang' : hour < 18 ? 'sore' : 'malam';
  const today = now.toLocaleDateString('id-ID', { dateStyle: 'full', timeZone });
  return (
    <div className="heading intro">
      <div>
        <h1>
          Selamat {period}, <strong>{name.split(' ')[0]}!</strong>
        </h1>
        <p>
          <CalendarDays size={16} />
          {today}
        </p>
      </div>
      {onRestock && (
        <button className="primary" onClick={onRestock}>
          <Plus />
          Buat rencana restok
        </button>
      )}
    </div>
  );
}
