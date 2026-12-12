import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus, Search, Pencil, Trash2, ChevronLeft, Copy, ExternalLink, Layers3 } from 'lucide-react';
import { z } from 'zod';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/EmptyState';
import { PageFade } from '@/components/ui/motion';
import { formatINR } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { MatchingLeads } from '@/features/inventory/Matching';

type Builder = { id: string; name: string; tier: 'A' | 'B' | 'C'; notes: string | null; deleted_at: string | null };
type Project = { id: string; builder_id: string; name: string; city: string; locality: string | null; status: 'under_construction' | 'ready_to_move' | 'upcoming' | 'sold_out'; configurations: string | null; price_min: number | null; price_max: number | null; brochure_path: string | null; deleted_at: string | null; builder?: Builder | null };
type Unit = { id: string; project_id: string; tower: string | null; unit_number: string; floor: number | null; bhk: number; area_sqft: number | null; price: number; availability: 'available' | 'held' | 'sold'; deleted_at: string | null };
type InventoryData = { builders: Builder[]; projects: Project[]; units: Unit[] };

const statusLabels: Record<Project['status'], string> = { under_construction: 'Under construction', ready_to_move: 'Ready to move', upcoming: 'Upcoming', sold_out: 'Sold out' };
const statusClasses: Record<Project['status'], string> = { under_construction: 'bg-amber-900/30 text-amber-200', ready_to_move: 'bg-emerald-900/30 text-emerald-200', upcoming: 'bg-blue-900/30 text-blue-200', sold_out: 'bg-stone-800 text-stone-300' };
const optionalMoney = z.preprocess((value) => value === '' || value === null ? null : value, z.coerce.number().nonnegative().nullable());
const optionalPositive = z.preprocess((value) => value === '' || value === null ? null : value, z.coerce.number().positive().nullable());
const optionalFloor = z.preprocess((value) => value === '' || value === null ? null : value, z.coerce.number().int().nullable());
const projectSchema = z.object({ name: z.string().trim().min(1), builder_id: z.string().min(1), city: z.string().trim().min(1), locality: z.string().trim().optional(), status: z.enum(['under_construction', 'ready_to_move', 'upcoming', 'sold_out']), configurations: z.string().optional(), price_min: optionalMoney, price_max: optionalMoney }).refine((v) => v.price_min == null || v.price_max == null || v.price_max >= v.price_min, { path: ['price_max'], message: 'Maximum price must be at least minimum price.' });
const builderSchema = z.object({ name: z.string().trim().min(1), tier: z.enum(['A', 'B', 'C']), notes: z.string().optional() });
const unitSchema = z.object({ project_id: z.string().min(1), tower: z.string().optional(), unit_number: z.string().trim().min(1), floor: optionalFloor, bhk: z.coerce.number().int().positive(), area_sqft: optionalPositive, price: z.coerce.number().positive(), availability: z.enum(['available', 'held', 'sold']) });

async function loadInventory(): Promise<InventoryData> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const [builderRes, projectRes, unitRes] = await Promise.all([
    supabase.from('builders').select('*').is('deleted_at', null).order('name'),
    supabase.from('projects').select('*').is('deleted_at', null).order('name'),
    supabase.from('units').select('*').is('deleted_at', null).order('unit_number'),
  ]);
  const error = builderRes.error ?? projectRes.error ?? unitRes.error;
  if (error) throw error;
  const builders = (builderRes.data ?? []) as Builder[];
  const projects = (projectRes.data ?? []).filter((project) => builders.some((builder) => builder.id === project.builder_id)).map((project) => ({ ...project, builder: builders.find((builder) => builder.id === project.builder_id) ?? null })) as Project[];
  const visibleProjectIds = new Set(projects.map((project) => project.id));
  const units = (unitRes.data ?? []).filter((unit) => visibleProjectIds.has(unit.project_id)) as Unit[];
  return { builders, projects, units };
}

export function Inventory() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['inventory'], queryFn: loadInventory });
  const [tab, setTab] = useState<'Projects' | 'Builders' | 'Units'>('Projects');
  const [search, setSearch] = useState('');
  const [builderTier, setBuilderTier] = useState('');
  const [modal, setModal] = useState<'builder' | 'project' | 'unit' | null>(null);
  const [editing, setEditing] = useState<Builder | Project | Unit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState({ city: '', status: '', builder: '', min: '', max: '', project: '', bhk: '', availability: '' });
  const data = query.data;
  const projects = data?.projects ?? [];
  const units = data?.units ?? [];
  const builders = data?.builders ?? [];
  const shownProjects = projects.filter((p) => `${p.name} ${p.city} ${p.locality ?? ''} ${p.builder?.name ?? ''}`.toLowerCase().includes(search.toLowerCase()) && (!filters.city || p.city.toLowerCase().includes(filters.city.toLowerCase())) && (!filters.status || p.status === filters.status) && (!filters.builder || p.builder_id === filters.builder) && (!filters.min || (p.price_max ?? 0) >= Number(filters.min)) && (!filters.max || (p.price_min ?? Infinity) <= Number(filters.max)));
  const shownBuilders = builders.filter((b) => `${b.name} ${b.tier} ${b.notes ?? ''}`.toLowerCase().includes(search.toLowerCase()) && (!builderTier || b.tier === builderTier));
  const shownUnits = units.filter((u) => {
    const project = projects.find((p) => p.id === u.project_id);
    return `${u.unit_number} ${u.tower ?? ''} ${project?.name ?? ''}`.toLowerCase().includes(search.toLowerCase()) && (!filters.project || u.project_id === filters.project) && (!filters.bhk || u.bhk === Number(filters.bhk)) && (!filters.availability || u.availability === filters.availability) && (!filters.min || u.price >= Number(filters.min)) && (!filters.max || u.price <= Number(filters.max));
  });
  const open = (kind: 'builder' | 'project' | 'unit', row: Builder | Project | Unit | null = null) => { setError(null); setEditing(row); setModal(kind); };
  const refresh = async () => { await client.invalidateQueries({ queryKey: ['inventory'] }); await client.invalidateQueries({ queryKey: ['inventory-match-data'] }); };
  const save = async (table: 'builders' | 'projects' | 'units', row: Record<string, unknown>, id?: string) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const result = id
      ? await supabase.from(table).update({ ...row, updated_at: new Date().toISOString() }).eq('id', id).is('deleted_at', null)
      : await supabase.from(table).insert(row);
    if (result.error) {
      if (result.error.code === '23505' && table === 'builders') throw new Error('A builder with this name already exists.');
      throw result.error;
    }
    await refresh();
    setModal(null);
    setEditing(null);
  };
  const softDelete = async (table: 'builders' | 'projects' | 'units', id: string) => {
    if (!supabase) { setError('Supabase is not configured.'); return; }
    setError(null);
    const { error: err } = await supabase.from(table).update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', id).is('deleted_at', null);
    if (err) { setError(err.message); return; }
    await refresh();
  };
  const changeAvailability = async (unit: Unit, availability: Unit['availability']) => {
    if (!supabase) { setError('Supabase is not configured.'); return; }
    const { error: err } = await supabase.from('units').update({ availability, updated_at: new Date().toISOString() }).eq('id', unit.id).is('deleted_at', null);
    if (err) setError(err.message); else await refresh();
  };
  const submit = async (table: 'builders' | 'projects' | 'units', raw: unknown, schema: z.ZodType, id?: string) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Please check the form.');
    if (table === 'units') {
      const row = parsed.data as z.infer<typeof unitSchema>;
      if (!supabase) throw new Error('Supabase is not configured.');
      let check = supabase.from('units').select('id').eq('project_id', row.project_id).eq('unit_number', row.unit_number).is('deleted_at', null);
      check = row.tower ? check.eq('tower', row.tower) : check.is('tower', null);
      const { data: existing, error: checkError } = await check.limit(1);
      if (checkError) throw checkError;
      if (existing?.some((item) => item.id !== id)) throw new Error('This unit number already exists in this project and tower.');
    }
    await save(table, parsed.data as Record<string, unknown>, id);
  };

  return <PageFade><header className="flex flex-wrap items-end justify-between gap-4"><div><p className="label-caps">Portfolio</p><h1 className="font-display text-4xl mt-1">Inventory</h1></div><div className="flex gap-2">{tab !== 'Units' && <button onClick={() => open(tab === 'Builders' ? 'builder' : 'project')} className="min-h-11 rounded-tile bg-accent px-4 text-sm font-medium text-[#0B0B0F] inline-flex items-center gap-2"><Plus size={16} /> Add {tab === 'Builders' ? 'builder' : 'project'}</button>}{tab === 'Units' && <button onClick={() => open('unit')} className="min-h-11 rounded-tile bg-accent px-4 text-sm font-medium text-[#0B0B0F] inline-flex items-center gap-2"><Plus size={16} /> Add unit</button>}</div></header>
    <div className="mt-5 flex gap-2 border-b border-hairline">{(['Projects', 'Builders', 'Units'] as const).map((item) => <button key={item} onClick={() => setTab(item)} className={`min-h-11 px-4 text-sm border-b-2 ${tab === item ? 'border-accent text-accent' : 'border-transparent text-muted'}`}>{item}</button>)}</div>
    {tab === 'Projects' && data && <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">{[['Projects', projects.length], ['Available units', units.filter((u) => u.availability === 'available').length], ['Held', units.filter((u) => u.availability === 'held').length], ['Sold', units.filter((u) => u.availability === 'sold').length]].map(([label, count]) => <div key={String(label)} className="rounded-tile border border-hairline surface p-3"><p className="text-xl font-display">{count}</p><p className="text-xs text-muted">{label}</p></div>)}</div>}
    <div className="mt-4 flex flex-col gap-3 lg:flex-row"><label className="relative flex-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Search ${tab.toLowerCase()}…`} className="w-full min-h-11 rounded-pill border border-hairline surface pl-9 pr-3 text-sm" /></label>
      {tab === 'Projects' && <div className="grid grid-cols-2 md:grid-cols-4 gap-2"><input placeholder="City" value={filters.city} onChange={(e) => setFilters({ ...filters, city: e.target.value })} className="min-h-11 rounded-tile border border-hairline surface px-3 text-sm" /><select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} className="min-h-11 rounded-tile border border-hairline surface px-2 text-sm"><option value="">All statuses</option>{Object.entries(statusLabels).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select><select value={filters.builder} onChange={(e) => setFilters({ ...filters, builder: e.target.value })} className="min-h-11 rounded-tile border border-hairline surface px-2 text-sm"><option value="">All builders</option>{builders.map((b) => <option value={b.id} key={b.id}>{b.name}</option>)}</select><input type="number" placeholder="Min budget" value={filters.min} onChange={(e) => setFilters({ ...filters, min: e.target.value })} className="min-h-11 rounded-tile border border-hairline surface px-3 text-sm" /><input type="number" placeholder="Max budget" value={filters.max} onChange={(e) => setFilters({ ...filters, max: e.target.value })} className="min-h-11 rounded-tile border border-hairline surface px-3 text-sm" /></div>}
      {tab === 'Units' && <div className="grid grid-cols-2 md:grid-cols-4 gap-2"><select value={filters.project} onChange={(e) => setFilters({ ...filters, project: e.target.value })} className="min-h-11 rounded-tile border border-hairline surface px-2 text-sm"><option value="">All projects</option>{projects.map((p) => <option value={p.id} key={p.id}>{p.name}</option>)}</select><select value={filters.bhk} onChange={(e) => setFilters({ ...filters, bhk: e.target.value })} className="min-h-11 rounded-tile border border-hairline surface px-2 text-sm"><option value="">All BHK</option>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select><select value={filters.availability} onChange={(e) => setFilters({ ...filters, availability: e.target.value })} className="min-h-11 rounded-tile border border-hairline surface px-2 text-sm"><option value="">All availability</option>{['available', 'held', 'sold'].map((v) => <option key={v}>{v}</option>)}</select><input type="number" placeholder="Min price" value={filters.min} onChange={(e) => setFilters({ ...filters, min: e.target.value })} className="min-h-11 rounded-tile border border-hairline surface px-3 text-sm" /><input type="number" placeholder="Max price" value={filters.max} onChange={(e) => setFilters({ ...filters, max: e.target.value })} className="min-h-11 rounded-tile border border-hairline surface px-3 text-sm" /></div>}
      {tab === 'Builders' && <select value={builderTier} onChange={(e) => setBuilderTier(e.target.value)} className="min-h-11 rounded-tile border border-hairline surface px-3 text-sm"><option value="">All tiers</option>{['A', 'B', 'C'].map((tier) => <option key={tier}>{tier}</option>)}</select>}
    </div>
    {error && <p role="alert" className="mt-4 rounded-tile border border-red-900/50 p-3 text-sm text-red-300">{error}</p>}
    {query.isLoading ? <div className="mt-6 grid md:grid-cols-2 xl:grid-cols-3 gap-4">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-52" />)}</div> : query.isError ? <ErrorState message="Could not load inventory." onRetry={() => void query.refetch()} /> :
      tab === 'Projects' ? shownProjects.length ? <div className="mt-5 grid md:grid-cols-2 xl:grid-cols-3 gap-4">{shownProjects.map((project) => <ProjectCard key={project.id} project={project} units={units.filter((u) => u.project_id === project.id)} onEdit={() => open('project', project)} onDelete={() => void softDelete('projects', project.id)} />)}</div> : <EmptyState icon={<Building2 size={20} />} title="No projects found" description="Add a project or change your search and filters." action={<button onClick={() => open('project')} className="min-h-11 rounded-pill bg-accent px-4 text-sm text-[#0B0B0F]">Add project</button>} /> :
      tab === 'Builders' ? shownBuilders.length ? <div className="mt-5 grid md:grid-cols-2 xl:grid-cols-3 gap-4">{shownBuilders.map((builder) => <Card key={builder.id} className="p-5"><div className="flex justify-between"><div><h2 className="font-display text-2xl">{builder.name}</h2><p className="text-sm text-muted mt-1">Tier {builder.tier} · {projects.filter((p) => p.builder_id === builder.id).length} projects</p></div><span className="flex gap-2"><button aria-label="Edit builder" onClick={() => open('builder', builder)}><Pencil size={16} /></button><button aria-label="Delete builder" onClick={() => void softDelete('builders', builder.id)}><Trash2 size={16} /></button></span></div>{builder.notes && <p className="text-sm text-muted mt-3">{builder.notes}</p>}</Card>)}</div> : <EmptyState title="No builders yet" description="Add a builder before creating projects." action={<button onClick={() => open('builder')} className="min-h-11 rounded-pill bg-accent px-4 text-sm text-[#0B0B0F]">Add builder</button>} /> : shownUnits.length ? <UnitsTable units={shownUnits} projects={projects} onEdit={(u) => open('unit', u)} onDelete={(u) => void softDelete('units', u.id)} onAvailability={changeAvailability} /> : <EmptyState title="No units found" description="Add units to a project, or adjust the filters." action={<button onClick={() => open('unit')} className="min-h-11 rounded-pill bg-accent px-4 text-sm text-[#0B0B0F]">Add unit</button>} />}
    {modal && <FormDialog kind={modal} initial={editing} builders={builders} projects={projects} onClose={() => setModal(null)} onSubmit={submit} />}
  </PageFade>;
}

function ProjectCard({ project, units, onEdit, onDelete }: { project: Project; units: Unit[]; onEdit: () => void; onDelete: () => void }) {
  return <Card className="p-5"><div className="flex justify-between gap-3"><div className="min-w-0"><Link to={`/inventory/projects/${project.id}`} className="font-display text-2xl hover:text-accent">{project.name}</Link><p className="text-sm text-muted mt-1">{project.builder?.name} · {project.city}{project.locality ? `, ${project.locality}` : ''}</p></div><div className="flex gap-3"><button onClick={onEdit} aria-label="Edit project"><Pencil size={16} /></button><button onClick={onDelete} aria-label="Delete project"><Trash2 size={16} /></button></div></div><span className={`inline-block mt-3 rounded-pill px-3 py-1 text-xs ${statusClasses[project.status]}`}>{statusLabels[project.status]}</span><p className="text-sm mt-3">{project.configurations || 'Configurations not specified'}</p><p className="font-medium mt-2">{project.price_min != null && project.price_max != null ? `${formatINR(project.price_min)} – ${formatINR(project.price_max)}` : 'Price on request'}</p><div className="mt-4 flex gap-4 text-xs text-muted"><span>{units.filter((u) => u.availability === 'available').length} available</span><span>{units.filter((u) => u.availability === 'held').length} held</span><span>{units.filter((u) => u.availability === 'sold').length} sold</span></div></Card>;
}

function UnitsTable({ units, projects, onEdit, onDelete, onAvailability }: { units: Unit[]; projects: Project[]; onEdit: (u: Unit) => void; onDelete: (u: Unit) => void; onAvailability: (u: Unit, a: Unit['availability']) => void }) {
  return <div className="mt-5 overflow-x-auto rounded-card border border-hairline"><table className="w-full min-w-[850px] text-sm"><thead className="surface-raised"><tr>{['Project', 'Tower / Unit', 'Floor', 'BHK', 'Area', 'Price', 'Availability', 'Actions'].map((x) => <th key={x} className="px-4 py-3 text-left label-caps">{x}</th>)}</tr></thead><tbody>{units.map((unit) => <tr key={unit.id} className="border-t border-hairline"><td className="px-4 py-3">{projects.find((p) => p.id === unit.project_id)?.name}</td><td className="px-4 py-3">{unit.tower ?? '—'} / {unit.unit_number}</td><td className="px-4 py-3">{unit.floor ?? '—'}</td><td className="px-4 py-3">{unit.bhk} BHK</td><td className="px-4 py-3">{unit.area_sqft ? `${unit.area_sqft.toLocaleString('en-IN')} sq ft` : '—'}</td><td className="px-4 py-3">{formatINR(unit.price)}</td><td className="px-4 py-3"><select value={unit.availability} onChange={(e) => onAvailability(unit, e.target.value as Unit['availability'])} className="min-h-10 rounded-tile border border-hairline surface px-2"><option>available</option><option>held</option><option>sold</option></select></td><td className="px-4 py-3"><button onClick={() => onEdit(unit)} className="mr-3"><Pencil size={15} /></button><button onClick={() => onDelete(unit)}><Trash2 size={15} /></button></td></tr>)}</tbody></table></div>;
}

function FormDialog({ kind, initial, builders, projects, onClose, onSubmit }: { kind: 'builder' | 'project' | 'unit'; initial: Builder | Project | Unit | null; builders: Builder[]; projects: Project[]; onClose: () => void; onSubmit: (table: 'builders' | 'projects' | 'units', values: unknown, schema: z.ZodType, id?: string) => Promise<void> }) {
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const base = 'mt-1 w-full min-h-11 rounded-tile border border-hairline surface px-3 text-sm';
  const builder = kind === 'builder' ? initial as Builder | null : null;
  const project = kind === 'project' ? initial as Project | null : null;
  const unit = kind === 'unit' ? initial as Unit | null : null;
  const title = `${initial ? 'Edit' : 'Add'} ${kind}`;
  const action = async (values: unknown, schema: z.ZodType, table: 'builders' | 'projects' | 'units') => { setError(''); setBusy(true); try { await onSubmit(table, values, schema, initial?.id); onClose(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save changes.'); } finally { setBusy(false); } };
  const field = (name: string, label: string, value: string, set: (value: string) => void, props: Record<string, string> = {}) => <label className="block text-sm">{label}<input {...props} value={value} onChange={(e) => set(e.target.value)} className={base} /></label>;
  const [builderName, setBuilderName] = useState(builder?.name ?? ''); const [tier, setTier] = useState(builder?.tier ?? 'A'); const [notes, setNotes] = useState(builder?.notes ?? '');
  const [projectName, setProjectName] = useState(project?.name ?? ''); const [builderId, setBuilderId] = useState(project?.builder_id ?? builders[0]?.id ?? ''); const [city, setCity] = useState(project?.city ?? ''); const [locality, setLocality] = useState(project?.locality ?? ''); const [status, setStatus] = useState<Project['status']>(project?.status ?? 'upcoming'); const [configurations, setConfigurations] = useState(project?.configurations ?? ''); const [priceMin, setPriceMin] = useState(project?.price_min?.toString() ?? ''); const [priceMax, setPriceMax] = useState(project?.price_max?.toString() ?? '');
  const [projectId, setProjectId] = useState(unit?.project_id ?? projects[0]?.id ?? ''); const [tower, setTower] = useState(unit?.tower ?? ''); const [unitNumber, setUnitNumber] = useState(unit?.unit_number ?? ''); const [floor, setFloor] = useState(unit?.floor?.toString() ?? ''); const [bhk, setBhk] = useState(unit?.bhk?.toString() ?? '2'); const [area, setArea] = useState(unit?.area_sqft?.toString() ?? ''); const [price, setPrice] = useState(unit?.price?.toString() ?? ''); const [availability, setAvailability] = useState<Unit['availability']>(unit?.availability ?? 'available');
  return <Modal title={title} onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); void action(kind === 'builder' ? { name: builderName, tier, notes } : kind === 'project' ? { name: projectName, builder_id: builderId, city, locality, status, configurations, price_min: priceMin || null, price_max: priceMax || null } : { project_id: projectId, tower, unit_number: unitNumber, floor: floor || null, bhk, area_sqft: area || null, price, availability }, kind === 'builder' ? builderSchema : kind === 'project' ? projectSchema : unitSchema, kind === 'builder' ? 'builders' : kind === 'project' ? 'projects' : 'units'); }} className="max-h-[75vh] space-y-3 overflow-y-auto pr-1">
    {kind === 'builder' && <>{field('name', 'Name', builderName, setBuilderName)}<label className="block text-sm">Tier<select value={tier} onChange={(e) => setTier(e.target.value as Builder['tier'])} className={base}>{['A', 'B', 'C'].map((x) => <option key={x}>{x}</option>)}</select></label><label className="block text-sm">Notes<textarea value={notes} onChange={(e) => setNotes(e.target.value)} className={`${base} min-h-20 py-2`} /></label></>}
    {kind === 'project' && <>{field('name', 'Project name', projectName, setProjectName)}<label className="block text-sm">Builder<select value={builderId} onChange={(e) => setBuilderId(e.target.value)} className={base}><option value="">Choose builder</option>{builders.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>{field('city', 'City', city, setCity)}{field('locality', 'Locality', locality, setLocality)}<label className="block text-sm">Status<select value={status} onChange={(e) => setStatus(e.target.value as Project['status'])} className={base}>{Object.entries(statusLabels).map(([v, label]) => <option value={v} key={v}>{label}</option>)}</select></label>{field('configurations', 'Configurations', configurations, setConfigurations, { placeholder: '2, 3 BHK' })}<div className="grid grid-cols-2 gap-3">{field('min', 'Minimum price (₹)', priceMin, setPriceMin, { type: 'number' })}{field('max', 'Maximum price (₹)', priceMax, setPriceMax, { type: 'number' })}</div></>}
    {kind === 'unit' && <><label className="block text-sm">Project<select value={projectId} onChange={(e) => setProjectId(e.target.value)} className={base}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>{field('tower', 'Tower', tower, setTower)}{field('unit_number', 'Unit number', unitNumber, setUnitNumber)}<div className="grid grid-cols-2 gap-3">{field('floor', 'Floor', floor, setFloor, { type: 'number' })}{field('bhk', 'BHK', bhk, setBhk, { type: 'number' })}{field('area', 'Area (sq ft)', area, setArea, { type: 'number' })}{field('price', 'Price (₹)', price, setPrice, { type: 'number' })}</div><label className="block text-sm">Availability<select value={availability} onChange={(e) => setAvailability(e.target.value as Unit['availability'])} className={base}><option>available</option><option>held</option><option>sold</option></select></label></>}
    {error && <p role="alert" className="text-sm text-red-400">{error}</p>}<button disabled={busy} className="min-h-11 w-full rounded-tile bg-accent text-sm font-medium text-[#0B0B0F] disabled:opacity-50">{busy ? 'Saving…' : 'Save'}</button>
  </form></Modal>;
}

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) { return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><section role="dialog" aria-modal="true" aria-label={title} className="surface w-full max-w-lg rounded-card border border-hairline p-5"><div className="mb-4 flex justify-between"><h2 className="font-display text-2xl">{title}</h2><button onClick={onClose} className="min-h-11 min-w-11" aria-label="Close">×</button></div>{children}</section></div>; }

export function ProjectDetail() {
  const { id = '' } = useParams(); const client = useQueryClient();
  const [sortAsc, setSortAsc] = useState(true); const [unitModal, setUnitModal] = useState(false); const [bulkOpen, setBulkOpen] = useState(false); const [error, setError] = useState('');
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const query = useQuery({ queryKey: ['inventory-project', id], queryFn: async () => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const [projectRes, unitRes, builderRes] = await Promise.all([
      supabase.from('projects').select('*').eq('id', id).is('deleted_at', null).single(),
      supabase.from('units').select('*').eq('project_id', id).is('deleted_at', null).order('price'),
      supabase.from('builders').select('*').is('deleted_at', null),
    ]);
    const err = projectRes.error ?? unitRes.error ?? builderRes.error; if (err) throw err;
    const builder = (builderRes.data ?? []).find((b) => b.id === projectRes.data.builder_id);
    if (!builder) throw new Error('This project’s builder is unavailable.');
    return { project: { ...projectRes.data, builder } as Project, units: (unitRes.data ?? []) as Unit[] };
  } });
  if (query.isLoading) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64" /></div>;
  if (query.isError || !query.data) return <ErrorState message={query.error?.message ?? 'Could not load this project.'} onRetry={() => void query.refetch()} />;
  const { project, units } = query.data; const available = units.filter((u) => u.availability === 'available');
  const groups = [...new Set(units.map((u) => u.bhk))].sort((a, b) => a - b).map((group) => { const rows = units.filter((u) => u.bhk === group); const prices = rows.map((u) => u.price); return { bhk: group, min: Math.min(...prices), max: Math.max(...prices), avgSqft: rows.filter((u) => u.area_sqft).reduce((sum, u) => sum + u.price / (u.area_sqft ?? 1), 0) / (rows.filter((u) => u.area_sqft).length || 1), available: rows.filter((u) => u.availability === 'available').length }; });
  const copyList = async () => { const text = [`${project.name} price list`, ...groups.map((g) => `${g.bhk} BHK: ${formatINR(g.min)} – ${formatINR(g.max)} | ${g.available} available`)].join('\n'); try { await navigator.clipboard.writeText(text); setError('Price list copied.'); } catch { setError('Could not access clipboard. Copy is unavailable in this browser.'); } };
  const bulkSave = async (rows: Array<Record<string, unknown>>) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const numbers = rows.map((row) => String(row.unit_number));
    if (new Set(numbers).size !== numbers.length) throw new Error('The generated pattern contains duplicate unit numbers.');
    let check = supabase.from('units').select('unit_number').eq('project_id', id).in('unit_number', numbers).is('deleted_at', null);
    check = rows[0]?.tower ? check.eq('tower', String(rows[0].tower)) : check.is('tower', null);
    const { data: existing, error: checkError } = await check;
    if (checkError) throw checkError;
    if (existing?.length) throw new Error('Some generated unit numbers already exist in this project and tower.');
    const { error: err } = await supabase.from('units').insert(rows);
    if (err) throw err;
    await client.invalidateQueries({ queryKey: ['inventory-project', id] });
    await client.invalidateQueries({ queryKey: ['inventory'] });
    await setBulkOpen(false);
  };
  const saveSingleUnit = async (values: unknown, schema: z.ZodType, idToUpdate?: string) => {
    const parsed = schema.safeParse(values); if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Check unit details.');
    if (!supabase) throw new Error('Supabase is not configured.'); const row = parsed.data as z.infer<typeof unitSchema>;
    let check = supabase.from('units').select('id').eq('project_id', row.project_id).eq('unit_number', row.unit_number).is('deleted_at', null); check = row.tower ? check.eq('tower', row.tower) : check.is('tower', null);
    const { data: found, error: checkErr } = await check.limit(1); if (checkErr) throw checkErr; if (found?.some((u) => u.id !== idToUpdate)) throw new Error('This unit number already exists in this project and tower.');
    const result = idToUpdate ? await supabase.from('units').update({ ...row, updated_at: new Date().toISOString() }).eq('id', idToUpdate).is('deleted_at', null) : await supabase.from('units').insert(row);
    if (result.error) throw result.error; await client.invalidateQueries({ queryKey: ['inventory-project', id] }); await client.invalidateQueries({ queryKey: ['inventory'] }); setUnitModal(false);
  };
  const removeUnit = async (unit: Unit) => { if (!supabase) { setError('Supabase is not configured.'); return; } const { error: err } = await supabase.from('units').update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', unit.id).is('deleted_at', null); if (err) setError(err.message); else { await client.invalidateQueries({ queryKey: ['inventory-project', id] }); await client.invalidateQueries({ queryKey: ['inventory'] }); } };
  const openBrochure = async () => { if (!project.brochure_path || !supabase) return; const { data, error: signedError } = await supabase.storage.from('project-brochures').createSignedUrl(project.brochure_path, 60); if (signedError) setError(signedError.message); else window.open(data.signedUrl, '_blank', 'noopener,noreferrer'); };
  const matchProject = { ...project, units: units.map((u) => ({ price: u.price, bhk: u.bhk, availability: u.availability })) };
  return <PageFade><Link to="/inventory" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-accent"><ChevronLeft size={16} /> Inventory</Link><header className="mt-3 flex flex-wrap justify-between gap-4"><div><p className="label-caps">{project.builder?.name} · {project.city}</p><h1 className="font-display text-4xl mt-1">{project.name}</h1><p className="text-muted mt-2">{project.locality}</p></div><div className="flex gap-2"><button onClick={() => setUnitModal(true)} className="min-h-11 rounded-tile bg-accent px-4 text-sm text-[#0B0B0F]"><Plus size={15} className="inline" /> Add unit</button><button onClick={() => setBulkOpen(true)} className="min-h-11 rounded-tile border border-hairline px-4 text-sm"><Layers3 size={15} className="inline" /> Generate units</button></div></header>
    {error && <p role="status" className="mt-4 text-sm text-accent">{error}</p>}<div className="mt-5 grid md:grid-cols-3 gap-3"><Card className="p-4"><p className="label-caps">Status</p><p className="mt-2">{statusLabels[project.status]}</p></Card><Card className="p-4"><p className="label-caps">Configurations</p><p className="mt-2">{project.configurations || '—'}</p></Card><Card className="p-4"><p className="label-caps">Price range</p><p className="mt-2">{project.price_min != null && project.price_max != null ? `${formatINR(project.price_min)} – ${formatINR(project.price_max)}` : 'Price on request'}</p></Card></div>
    <div className="mt-6 grid xl:grid-cols-3 gap-6 items-start"><div className="xl:col-span-2 space-y-6"><section><div className="mb-3 flex justify-between items-center"><h2 className="font-display text-2xl">Price list</h2><button onClick={() => void copyList()} className="min-h-11 rounded-pill border border-hairline px-4 text-sm"><Copy size={14} className="inline mr-2" />Copy price list</button></div>{groups.length ? <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{groups.map((g) => <Card key={g.bhk} className="p-4"><p className="font-display text-xl">{g.bhk} BHK</p><p className="mt-2 text-sm">{formatINR(g.min)} – {formatINR(g.max)}</p><p className="mt-1 text-xs text-muted">Avg. {formatINR(g.avgSqft)} / sq ft · {g.available} available</p></Card>)}</div> : <p className="text-sm text-muted">Add units to create a price list.</p>}</section>
      <section><div className="flex justify-between items-center mb-3"><h2 className="font-display text-2xl">Available units</h2><button onClick={() => setSortAsc(!sortAsc)} className="min-h-11 rounded-pill border border-hairline px-3 text-xs">Price {sortAsc ? '↑' : '↓'}</button></div><div className="overflow-x-auto rounded-card border border-hairline"><table className="w-full min-w-[640px] text-sm"><thead><tr>{['Tower', 'Unit', 'Floor', 'BHK', 'Area', 'Price'].map((x) => <th key={x} className="px-4 py-3 text-left label-caps">{x}</th>)}</tr></thead><tbody>{available.sort((a, b) => sortAsc ? a.price - b.price : b.price - a.price).map((u) => <tr key={u.id} className="border-t border-hairline"><td className="px-4 py-3">{u.tower ?? '—'}</td><td className="px-4 py-3">{u.unit_number}</td><td className="px-4 py-3">{u.floor ?? '—'}</td><td className="px-4 py-3">{u.bhk} BHK</td><td className="px-4 py-3">{u.area_sqft ?? '—'}</td><td className="px-4 py-3">{formatINR(u.price)}</td></tr>)}</tbody></table></div></section>
      <section><div className="flex justify-between items-center mb-3"><h2 className="font-display text-2xl">All units</h2></div><UnitsTable units={units} projects={[project]} onEdit={(u) => { setEditingUnit(u); setUnitModal(true); }} onDelete={(u) => void removeUnit(u)} onAvailability={async (u, availability) => { if (!supabase) return; const { error: e } = await supabase.from('units').update({ availability, updated_at: new Date().toISOString() }).eq('id', u.id).is('deleted_at', null); if (e) setError(e.message); else { await client.invalidateQueries({ queryKey: ['inventory-project', id] }); await client.invalidateQueries({ queryKey: ['inventory'] }); } }} /></section></div>
      <div className="space-y-6"><MatchingLeads project={matchProject} /><Card className="p-5"><h2 className="font-display text-2xl">Brochure</h2>{project.brochure_path ? <button onClick={() => void openBrochure()} className="mt-3 min-h-11 rounded-pill border border-hairline px-4 text-sm">Open brochure <ExternalLink size={14} className="inline ml-1" /></button> : <p className="mt-3 text-sm text-muted">Brochure upload needs a storage bucket</p>}</Card></div></div>
    {unitModal && <FormDialog key={editingUnit?.id ?? 'new'} kind="unit" initial={editingUnit} builders={[]} projects={[project]} onClose={() => { setUnitModal(false); setEditingUnit(null); }} onSubmit={async (_table, values, schema, unitId) => saveSingleUnit(values, schema, unitId)} />}{bulkOpen && <BulkUnitsDialog project={project} onClose={() => setBulkOpen(false)} onSave={bulkSave} />}
  </PageFade>;
}

function BulkUnitsDialog({ project, onClose, onSave }: { project: Project; onClose: () => void; onSave: (rows: Array<Record<string, unknown>>) => Promise<void> }) {
  const [tower, setTower] = useState('A'); const [from, setFrom] = useState('1'); const [to, setTo] = useState('5'); const [perFloor, setPerFloor] = useState('4'); const [bhk, setBhk] = useState('2'); const [area, setArea] = useState(''); const [basePrice, setBasePrice] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const rows = useMemo(() => { const list: Array<Record<string, unknown>> = []; for (let floor = Number(from); floor <= Number(to) && list.length < 2000; floor += 1) for (let n = 1; n <= Number(perFloor) && n <= 100; n += 1) list.push({ project_id: project.id, tower: tower || null, unit_number: `${floor}${String(n).padStart(2, '0')}`, floor, bhk: Number(bhk), area_sqft: area ? Number(area) : null, price: Number(basePrice) || 0, availability: 'available' }); return list; }, [project.id, tower, from, to, perFloor, bhk, area, basePrice]);
  const save = async () => { if (rows.some((row) => Number(row.price) <= 0) || rows.length === 0) { setError('Add a positive base price and a valid floor/unit range.'); return; } setBusy(true); setError(''); try { await onSave(rows); onClose(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not generate units.'); } finally { setBusy(false); } };
  return <Modal title="Generate units" onClose={onClose}><div className="grid grid-cols-2 gap-3">{[[tower, setTower, 'Tower'], [from, setFrom, 'Floor from'], [to, setTo, 'Floor to'], [perFloor, setPerFloor, 'Units per floor'], [bhk, setBhk, 'BHK'], [area, setArea, 'Area sq ft'], [basePrice, setBasePrice, 'Base price ₹']].map(([value, setter, label]) => <label key={String(label)} className="text-sm">{String(label)}<input type={label === 'Tower' ? 'text' : 'number'} value={String(value)} onChange={(e) => (setter as (value: string) => void)(e.target.value)} className="mt-1 min-h-11 w-full rounded-tile border border-hairline surface px-3" /></label>)}</div><p className="mt-3 text-sm text-muted">Preview: {rows.length} units · {rows.slice(0, 8).map((row) => row.unit_number).join(', ')}{rows.length > 8 ? ', …' : ''}</p>{error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}<button disabled={busy} onClick={() => void save()} className="mt-4 min-h-11 w-full rounded-tile bg-accent text-sm text-[#0B0B0F] disabled:opacity-50">{busy ? 'Saving…' : `Save ${rows.length} units`}</button></Modal>;
}
