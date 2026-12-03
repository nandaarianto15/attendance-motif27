export type RoleName = 'super_admin' | 'admin' | 'pic' | 'member';

export interface Role {
  id: number;
  name: RoleName;
  display_name: string;
  description?: string;
  permissions?: { id: number; name: string; group: string }[];
}

export interface User {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  position?: string | null;
  is_active: boolean;
  must_change_password?: boolean;
  role: Role | null;
  permissions: string[];
}

export interface Dealer {
  id: number;
  name: string;
  pic_name?: string | null;
  contact_name?: string | null;
  phone?: string | null;
  address?: string | null;
  is_active: boolean;
  events_count?: number;
}

export interface TeamMember {
  id: number;
  team_id: number;
  user_id?: number | null;
  name: string;
  role_in_team: string;
  phone?: string | null;
  is_active: boolean;
  event_assignments?: any[];
  attendance_records?: any[];
}

export interface Team {
  id: number;
  name: string;
  code: string;
  area?: string | null;
  pic_user_id?: number | null;
  pic?: { id: number; name: string; email: string; phone?: string } | null;
  description?: string | null;
  is_active: boolean;
  members_count?: number;
  events_count?: number;
  attendances_count?: number;
  members?: TeamMember[];
  events?: RoadshowEvent[];
}

export interface EventPersonnel {
  id?: number;
  team_member_id?: number | null;
  user_id?: number | null;
  name: string;
  role: string;
  phone?: string | null;
}

export interface RoadshowEvent {
  id: number;
  event_code: string;
  name: string;
  event_date: string;
  start_time?: string | null;
  end_time?: string | null;
  team_id?: number | null;
  dealer_id?: number | null;
  custom_team_name?: string | null;
  team_display_name: string;
  team?: Team | null;
  dealer?: string | null;
  dealer_record?: Dealer | null;
  area: string;
  province?: string | null;
  province_id?: string | null;
  location_name: string;
  district?: string | null;
  district_id?: string | null;
  village?: string | null;
  village_id?: string | null;
  regency?: string | null;
  regency_id?: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  status: 'scheduled' | 'ongoing' | 'completed' | 'cancelled';
  notes?: string | null;
  missing_fields: string[];
  is_complete: boolean;
  personnel?: EventPersonnel[];
  attendances?: Attendance[];
  activity_report?: ActivityReport | null;
}

export interface AttendanceMember {
  id?: number;
  team_member_id?: number | null;
  name: string;
  role?: string | null;
}

export interface Attendance {
  id: number;
  roadshow_event_id: number;
  team_id?: number | null;
  submitted_by: number;
  attendance_date: string;
  area: string;
  location_name: string;
  district?: string | null;
  personnel_name: string;
  check_in_at?: string | null;
  check_in_lat?: number | null;
  check_in_lng?: number | null;
  check_in_distance_meters?: number | null;
  check_in_photo_url?: string | null;
  check_out_at?: string | null;
  check_out_lat?: number | null;
  check_out_lng?: number | null;
  check_out_distance_meters?: number | null;
  check_out_photo_url?: string | null;
  time_drift_seconds?: number | null;
  status: 'checked_in' | 'completed';
  notes?: string | null;
  event?: RoadshowEvent;
  team?: Team;
  submitter?: { id: number; name: string };
  members?: AttendanceMember[];
}

export interface DisplayProduct {
  name: string;
  unit_count?: string;
}

export interface ActivityReportPhoto {
  id: number;
  photo_path: string;
  photo_url: string;
  caption?: string | null;
}

export interface ActivityReport {
  id: number;
  roadshow_event_id: number;
  attendance_id?: number | null;
  submitted_by: number;
  event_name: string;
  report_date: string;
  location_name: string;
  area: string;
  dealer?: string | null;
  district?: string | null;
  regency?: string | null;
  mechanics_count: string;
  visitors_count: string;
  motorkux_downloads: string;
  service_count: string;
  hot_prospect: string;
  deal_on_spot: string;
  sales_count: string;
  qr_scan_count: string;
  test_ride_count: string;
  display_products: DisplayProduct[];
  player_name?: string | null;
  player_phone?: string | null;
  singer_name?: string | null;
  singer_phone?: string | null;
  check_in_time?: string | null;
  check_out_time?: string | null;
  notes?: string | null;
  status: 'draft' | 'submitted' | 'verified';
  event?: RoadshowEvent;
  attendance?: Attendance;
  photos?: ActivityReportPhoto[];
  submitter?: { id: number; name: string };
}

export interface AppNotification {
  id: number;
  user_id: number;
  roadshow_event_id?: number | null;
  type: string;
  title: string;
  message: string;
  read_at?: string | null;
  created_at: string;
  event?: { id: number; event_code: string; name: string; event_date: string } | null;
}
