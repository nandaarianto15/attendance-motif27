import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import L from 'leaflet';
import { Crosshair, Loader2, MapPin } from 'lucide-react';
import api from '@/lib/api';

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
  onGeocodeError?: (message: string) => void;
  readOnly?: boolean;
  mapDraggable?: boolean;
  height?: string;
}

const INDONESIA_CENTER: [number, number] = [-2.5489, 118.0149];
const INDONESIA_DEFAULT_ZOOM = 5;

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
  onGeocodeError,
  readOnly = false,
  mapDraggable = true,
  height = '260px',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const reverseGeocodeControllerRef = useRef<AbortController | null>(null);
  const [geocoding, setGeocoding] = useState(false);

  const reverseGeocode = async (lat: number, lng: number) => {
    if (!onAddressResolved) return;
    reverseGeocodeControllerRef.current?.abort();
    const controller = new AbortController();
    reverseGeocodeControllerRef.current = controller;
    setGeocoding(true);
    try {
      const res = await api.get('/regions/reverse-geocode', {
        params: { lat, lng },
        signal: controller.signal,
      });
      const data = res.data?.data;
      if (!data) {
        onGeocodeError?.(res.data?.message || 'Alamat tidak ditemukan. Koordinat map tetap tersimpan.');
        return;
      }

      onAddressResolved({
        province: data.province || '',
        regency: data.regency || '',
        district: data.district || '',
        village: data.village || '',
        address: data.address || '',
      });
    } catch (error) {
      if (axios.isCancel(error)) return;

      const message = axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message || 'Layanan pencarian alamat tidak tersedia. Koordinat map tetap tersimpan.'
        : 'Terjadi kesalahan saat mencari alamat. Koordinat map tetap tersimpan.';
      onGeocodeError?.(message);
    } finally {
      if (reverseGeocodeControllerRef.current === controller) {
        reverseGeocodeControllerRef.current = null;
        setGeocoding(false);
      }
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

    const hasCoords = latitude !== null && longitude !== null;
    const map = L.map(containerRef.current, {
      dragging: mapDraggable,
      touchZoom: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
    }).setView(
      hasCoords ? [latitude, longitude] : INDONESIA_CENTER,
      hasCoords ? 14 : INDONESIA_DEFAULT_ZOOM
    );

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    if (hasCoords) {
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
      reverseGeocodeControllerRef.current?.abort();
      reverseGeocodeControllerRef.current = null;
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (latitude === null || longitude === null) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      map.setView(INDONESIA_CENTER, INDONESIA_DEFAULT_ZOOM);
      return;
    }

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
    map.setView([latitude, longitude], Math.max(map.getZoom(), 13));
  }, [latitude, longitude]);

  const locateMe = () => {
    if (!navigator.geolocation || !onChange) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        handleCoordinatePick(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        onGeocodeError?.('Izin lokasi GPS tidak tersedia.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <MapPin className="h-3.5 w-3.5 text-red-600 shrink-0" />
          {latitude !== null && longitude !== null
            ? `Koordinat: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
            : 'Klik pada map Indonesia atau pilih alamat wilayah di bawah'}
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
            <Crosshair className="h-3.5 w-3.5 text-red-600" />
            Lokasi Saya
          </button>
        )}
      </div>
      <div
        ref={containerRef}
        style={{
          height,
          ...(readOnly
            ? mapDraggable
              ? { touchAction: 'none', overscrollBehavior: 'contain' }
              : { touchAction: 'pan-y' }
            : {}),
        }}
        className={`w-full rounded-xl border border-zinc-200 overflow-hidden z-0 ${
          readOnly && mapDraggable ? 'overscroll-contain' : ''
        }`}
      />
    </div>
  );
};
