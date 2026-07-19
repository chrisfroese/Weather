/** Sensor administration: Basic-Auth-protected CRUD for local sensor
 * sources. Secrets are write-only (encrypted at rest server-side). */

import { useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  adminCreateSensor,
  adminDeleteSensor,
  adminListSensors,
  adminUpdateSensor,
  clearAdminCreds,
  hasAdminCreds,
  saveAdminCreds,
  type Sensor,
  type SensorInput,
} from '../lib/sensors'

const SENSOR_TYPES = ['temperature', 'humidity', 'wind', 'rain_gauge', 'custom']
const PROTOCOLS = ['http_json', 'prometheus', 'mqtt', 'influxdb', 'custom']

const EMPTY: SensorInput = {
  name: '',
  sensor_type: 'temperature',
  lat: 38.98,
  lon: -76.94,
  endpoint_url: '',
  protocol: 'http_json',
  poll_interval_seconds: 60,
  field_mapping: {},
  active: true,
}

const inputClass =
  'rounded border border-slate-600 bg-slate-800 px-2 py-1 text-sm text-slate-100 focus:border-sky-500 focus:outline-none'

export default function Admin() {
  const queryClient = useQueryClient()
  const [authed, setAuthed] = useState(hasAdminCreds)
  const [loginError, setLoginError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Sensor | null>(null)
  const [form, setForm] = useState<SensorInput>(EMPTY)
  const [authJson, setAuthJson] = useState('')
  const [mappingJson, setMappingJson] = useState('{}')
  const [formError, setFormError] = useState<string | null>(null)

  const sensors = useQuery({
    queryKey: ['admin-sensors'],
    queryFn: adminListSensors,
    enabled: authed,
    retry: false,
  })

  if (sensors.error?.message === 'unauthorized' && authed) {
    setAuthed(false)
  }

  const save = useMutation({
    mutationFn: (input: SensorInput) =>
      editing ? adminUpdateSensor(editing.id, input) : adminCreateSensor(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-sensors'] })
      setEditing(null)
      setForm(EMPTY)
      setAuthJson('')
      setMappingJson('{}')
      setFormError(null)
    },
    onError: (error: Error) => setFormError(error.message),
  })

  const remove = useMutation({
    mutationFn: adminDeleteSensor,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-sensors'] }),
  })

  function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    saveAdminCreds(String(data.get('username') ?? ''), String(data.get('password') ?? ''))
    setLoginError(null)
    setAuthed(true)
  }

  function startEdit(sensor: Sensor) {
    setEditing(sensor)
    setForm({
      name: sensor.name,
      sensor_type: sensor.sensor_type,
      lat: sensor.lat,
      lon: sensor.lon,
      endpoint_url: sensor.endpoint_url,
      protocol: sensor.protocol,
      poll_interval_seconds: sensor.poll_interval_seconds,
      field_mapping: sensor.field_mapping,
      active: sensor.active,
    })
    setMappingJson(JSON.stringify(sensor.field_mapping, null, 0))
    setAuthJson('')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    let mapping: Record<string, string>
    let auth: Record<string, unknown> | undefined
    try {
      mapping = JSON.parse(mappingJson || '{}')
    } catch {
      setFormError('Field mapping must be valid JSON (e.g. {"temperature": "data.temp_c"})')
      return
    }
    try {
      auth = authJson.trim() ? JSON.parse(authJson) : undefined
    } catch {
      setFormError('Auth config must be valid JSON or empty')
      return
    }
    save.mutate({ ...form, field_mapping: mapping, ...(auth !== undefined ? { auth_config: auth } : {}) })
  }

  if (!authed) {
    return (
      <main className="mx-auto max-w-sm p-6">
        <h2 className="text-xl font-semibold">Sensor administration</h2>
        <p className="mt-1 text-sm text-slate-400">
          Sign in with the admin credentials from your .env.
        </p>
        <form onSubmit={handleLogin} className="mt-4 flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Username
            <input name="username" autoComplete="username" required className={inputClass} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className={inputClass}
            />
          </label>
          {loginError && (
            <p role="alert" className="text-sm text-amber-400">
              {loginError}
            </p>
          )}
          <button
            type="submit"
            className="rounded bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-500"
          >
            Sign in
          </button>
        </form>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-5xl p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Sensor administration</h2>
        <button
          type="button"
          onClick={() => {
            clearAdminCreds()
            setAuthed(false)
          }}
          className="text-sm text-slate-400 underline hover:text-slate-200"
        >
          Sign out
        </button>
      </div>

      {sensors.error && sensors.error.message !== 'unauthorized' && (
        <p role="alert" className="mt-3 text-sm text-amber-400">
          {sensors.error.message}
        </p>
      )}

      <section aria-label="Configured sensors" className="mt-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="py-1 font-normal">Name</th>
              <th className="font-normal">Type</th>
              <th className="font-normal">Protocol</th>
              <th className="font-normal">Interval</th>
              <th className="font-normal">Status</th>
              <th className="font-normal">Last reading</th>
              <th className="font-normal"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {(sensors.data ?? []).map((sensor) => (
              <tr key={sensor.id} className="text-slate-300">
                <td className="py-1.5">{sensor.name}</td>
                <td>{sensor.sensor_type}</td>
                <td>{sensor.protocol}</td>
                <td>{sensor.poll_interval_seconds}s</td>
                <td>
                  {!sensor.active
                    ? 'inactive'
                    : sensor.last_error
                      ? `⚠ ${sensor.last_error.slice(0, 40)}`
                      : sensor.last_polled_at
                        ? 'ok'
                        : 'pending'}
                </td>
                <td className="max-w-40 truncate text-xs text-slate-400">
                  {sensor.last_reading
                    ? Object.entries(sensor.last_reading)
                        .filter(([k]) => k !== '_ts')
                        .map(([k, v]) => `${k}: ${String(v)}`)
                        .join(', ')
                    : '—'}
                </td>
                <td className="whitespace-nowrap text-right">
                  <button
                    type="button"
                    onClick={() => startEdit(sensor)}
                    className="px-1 text-sky-400 hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`Delete sensor "${sensor.name}"?`)) remove.mutate(sensor.id)
                    }}
                    className="px-1 text-rose-400 hover:underline"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {sensors.data?.length === 0 && (
              <tr>
                <td colSpan={7} className="py-3 text-slate-500">
                  No sensors configured yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section aria-label={editing ? `Edit sensor ${editing.name}` : 'Add sensor'} className="mt-6">
        <h3 className="text-sm font-semibold text-slate-300">
          {editing ? `Edit "${editing.name}"` : 'Add sensor'}
          {editing && (
            <button
              type="button"
              onClick={() => {
                setEditing(null)
                setForm(EMPTY)
                setMappingJson('{}')
              }}
              className="ml-2 text-xs text-slate-400 underline"
            >
              cancel
            </button>
          )}
        </h3>
        <form onSubmit={handleSubmit} className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Name
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Sensor type
            <select
              value={form.sensor_type}
              onChange={(e) => setForm({ ...form, sensor_type: e.target.value })}
              className={inputClass}
            >
              {SENSOR_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Latitude
            <input
              type="number"
              step="any"
              min={-90}
              max={90}
              value={form.lat}
              onChange={(e) => setForm({ ...form, lat: Number(e.target.value) })}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Longitude
            <input
              type="number"
              step="any"
              min={-180}
              max={180}
              value={form.lon}
              onChange={(e) => setForm({ ...form, lon: Number(e.target.value) })}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400 sm:col-span-2">
            Endpoint URL
            <input
              required
              value={form.endpoint_url}
              onChange={(e) => setForm({ ...form, endpoint_url: e.target.value })}
              placeholder="http://192.168.1.50/api/status"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Protocol
            <select
              value={form.protocol}
              onChange={(e) => setForm({ ...form, protocol: e.target.value })}
              className={inputClass}
            >
              {PROTOCOLS.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Poll interval (seconds)
            <input
              type="number"
              min={5}
              max={86400}
              value={form.poll_interval_seconds}
              onChange={(e) => setForm({ ...form, poll_interval_seconds: Number(e.target.value) })}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400 sm:col-span-2">
            Field mapping (canonical field → JSON dot-path or Prometheus metric)
            <textarea
              value={mappingJson}
              onChange={(e) => setMappingJson(e.target.value)}
              rows={2}
              spellCheck={false}
              placeholder='{"temperature": "data.temp_c"}'
              className={`${inputClass} font-mono`}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400 sm:col-span-2">
            Auth config (write-only; encrypted at rest; leave blank to keep existing
            {editing?.has_auth ? ' — currently set' : ''}; {'{}'} clears it)
            <textarea
              value={authJson}
              onChange={(e) => setAuthJson(e.target.value)}
              rows={2}
              spellCheck={false}
              placeholder='{"type": "bearer", "token": "..."}'
              className={`${inputClass} font-mono`}
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
              className="accent-sky-500"
            />
            Active (polled by the worker)
          </label>
          {formError && (
            <p role="alert" className="text-xs text-amber-400 sm:col-span-2">
              {formError}
            </p>
          )}
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={save.isPending}
              className="rounded bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {editing ? 'Save changes' : 'Create sensor'}
            </button>
          </div>
        </form>
      </section>
    </main>
  )
}
