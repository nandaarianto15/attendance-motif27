import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Loader2, MapPin } from 'lucide-react';

export interface ReverseGeocodeAddress {
  province?: string;
  regency?: string;
  district?: string;
  village?: string;
  address?: string;
}

interface LeafletMapPickerProps {
  latitude: number | null;
  longitude: number | null;
  onChange?: (lat: number, lng: number) => void;
  onAddressResolved?: (addr: ReverseGeocodeAddress) => void;
  readOnly?: boolean;
  height?: string;
}

const hondaPinIcon = L.divIcon({
  className: 'custom-honda-pin',
  html: `<div style="width:28px;height:28px;border-radius:9999px 9999px 9999px 0;background:#dc2626;border:3px solid #ffffff;box-shadow:0 4px 10px rgba(0,0,0,0.3);transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#ffffff;transform:rotate(45deg);"></div></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

export const LeafletMapPicker: React.FC<LeafletMapPickerProps> = ({
  latitude,
  longitude,
  onChange,
  onAddressResolved,
  readOnly = false,
  height = '260px',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const [geocoding, setGeocoding] = useState(false);

  const defaultLat = latitude ?? -6.914744;
  const defaultLng = longitude ?? 107.60981;

  const reverseGeocode = async (lat: number, lng: number) => {
    if (!onAddressResolved) return;
    setGeocoding(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&addressdetails=1&accept-language=id`
      );
      if (!res.ok) return;
      const data = await res.json();
      const addr = data.address || {};

      onAddressResolved({
        province: addr.state || addr.region || '',
        regency: addr.city || addr.county || addr.municipality || addr.town || '',
        district: addr.city_district || addr.district || addr.subdistrict || addr.suburb || '',
        village: addr.village || addr.neighbourhood || addr.quarter || addr.hamlet || '',
        address: data.display_name || '',
      });
    } catch {
      // Allow manual correction if Nominatim is unreachable
    } finally {
      setGeocoding(false);
    }
  };

  const handleCoordinatePick = (lat: number, lng: number) => {
    const roundedLat = Number(lat.toFixed(7));
    const roundedLng = Number(lng.toFixed(7));
    onChange?.(roundedLat, roundedLng);
    reverseGeocode(roundedLat, roundedLng);
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView([defaultLat, defaultLng], latitude ? 15 : 11);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    if (latitude !== null && longitude !== null) {
      const marker = L.marker([latitude, longitude], {
        icon: hondaPinIcon,
        draggable: !readOnly,
      }).addTo(map);

      if (!readOnly && onChange) {
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          handleCoordinatePick(pos.lat, pos.lng);
        });
      }
      markerRef.current = marker;
    }

    if (!readOnly && onChange) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;
        if (markerRef.current) {
          markerRef.current.setLatLng([lat, lng]);
        } else {
          const marker = L.marker([lat, lng], {
            icon: hondaPinIcon,
            draggable: true,
          }).addTo(map);
          marker.on('dragend', () => {
            const pos = marker.getLatLng();
            handleCoordinatePick(pos.lat, pos.lng);
          });
          markerRef.current = marker;
        }
        handleCoordinatePick(lat, lng);
      });
    }

    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 200);

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || latitude === null || longitude === null) return;

    if (markerRef.current) {
      markerRef.current.setLatLng([latitude, longitude]);
    } else {
      const marker = L.marker([latitude, longitude], {
        icon: hondaPinIcon,
        draggable: !readOnly,
      }).addTo(map);
      if (!readOnly && onChange) {
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          handleCoordinatePick(pos.lat, pos.lng);
        });
      }
      markerRef.current = marker;
    }
    map.setView([latitude, longitude], Math.max(map.getZoom(), 14));
  }, [latitude, longitude]);

  const locateMe = () => {
    if (!navigator.geolocation || !onChange) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      handleCoordinatePick(pos.coords.latitude, pos.coords.longitude);
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-zinc-600">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <MapPin className="h-3.5 w-3.5 text-red-600" />
          {latitude !== null && longitude !== null
            ? `Koordinat: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
            : 'Klik pada map untuk memilih lokasi event'}
          {geocoding && (
            <span className="inline-flex items-center gap-1 text-orange-600 ml-2">
              <Loader2 className="h-3 w-3 animate-spin" /> Mengambil alamat...
            </span>
          )}
        </span>
        {!readOnly && onChange && (
          <button
            type="button"
            onClick={locateMe}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors"
          >
            <Crosshair className="h-3.5 w-3.5 text-orange-600" />
            Lokasi Saya
          </button>
        )}
      </div>
      <div
        ref={containerRef}
        style={{ height }}
        className="w-full rounded-xl border border-zinc-200 overflow-hidden z-0"
      />
    </div>
  );
};
