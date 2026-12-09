import React from 'react';
import { MapPin } from 'lucide-react';
import { EventCountdown } from '@/components/ui/EventCountdown';
import { LeafletMapPicker } from '@/components/map/LeafletMapPicker';
import { RoadshowEvent } from '@/types';
import { formatTime } from '@/lib/format';

function getGoogleMapsUrl(event: RoadshowEvent): string {
  const query =
    event.latitude != null && event.longitude != null
      ? `${event.latitude},${event.longitude}`
      : [event.location_name, event.address, event.village, event.district, event.regency, event.province]
          .filter(Boolean)
          .join(', ');

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

interface RoadshowEventDetailsProps {
  event: RoadshowEvent;
  showPersonnel?: boolean;
  mapDraggable?: boolean;
  showGoogleMapsLink?: boolean;
}

export const RoadshowEventDetails: React.FC<RoadshowEventDetailsProps> = ({
  event,
  showPersonnel = true,
  mapDraggable = true,
  showGoogleMapsLink = false,
}) => (
  <div className="space-y-4 text-xs">
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
      <div>
        <p className="text-zinc-500">Team</p>
        <p className="font-semibold text-zinc-900">{event.team_display_name}</p>
      </div>
      <div>
        <p className="text-zinc-500">Dealer</p>
        <p className="font-semibold text-zinc-900">{event.dealer_record?.name || event.dealer || '-'}</p>
      </div>
      <div>
        <p className="text-zinc-500">Lokasi & Area</p>
        <p className="font-semibold text-zinc-900">
          {event.location_name} ({event.area})
        </p>
      </div>
      <div>
        <p className="text-zinc-500">Jam Acara & Countdown</p>
        <div className="flex flex-wrap items-center gap-2 mt-0.5">
          <p className="font-semibold text-zinc-900">
            {formatTime(event.start_time)} s/d {formatTime(event.end_time)}
          </p>
          <EventCountdown
            eventDate={event.event_date}
            startTime={event.start_time}
            endTime={event.end_time}
            status={event.status}
            showSeconds
          />
        </div>
      </div>
      <div className="sm:col-span-2">
        <div className={showGoogleMapsLink ? 'flex items-center justify-between gap-3' : ''}>
          <div className={showGoogleMapsLink ? 'min-w-0' : ''}>
            <p className="text-zinc-500">Alamat Event</p>
            <p className="font-medium text-zinc-800">
              {[event.village, event.district, event.regency, event.province].filter(Boolean).join(', ') || '-'}
            </p>
            <p className="text-zinc-500 mt-0.5">{event.address || '-'}</p>
          </div>
          {showGoogleMapsLink && (
            <a
              href={getGoogleMapsUrl(event)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Buka lokasi ${event.name} di Google Maps`}
              title="Buka di Google Maps"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white shadow-sm transition-colors hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2"
            >
              <MapPin className="h-5 w-5" />
            </a>
          )}
        </div>
      </div>
    </div>

    {event.latitude != null && event.longitude != null && (
      <LeafletMapPicker
        latitude={event.latitude}
        longitude={event.longitude}
        readOnly
        mapDraggable={mapDraggable}
        height="200px"
      />
    )}

    {showPersonnel && (
      <div>
        <p className="font-semibold text-zinc-800 mb-1.5">Personil Ditugaskan ({event.personnel?.length ?? 0}):</p>
        <div className="flex flex-wrap gap-1.5">
          {event.personnel?.map((personnel, index) => (
            <span key={personnel.id ?? index} className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1">
              <b className="text-red-600">{personnel.role}</b> • {personnel.name}
            </span>
          ))}
        </div>
      </div>
    )}
  </div>
);
