"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Plus,
  Upload,
  Pencil,
  Trash2,
  X,
  Loader2,
  UserPlus,
  Image as ImageIcon,
  Search,
  ChevronLeft,
  ChevronRight,
  Power,
} from "lucide-react";
import type { Candidate, PaginationMeta } from "@/lib/types";
import {
  getCharacterTheme,
  isCutoutCharacterImage,
} from "@/lib/theme/characters";

export default function CandidatesPage() {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    pageSize: 18,
    total: 0,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Candidate | null>(null);

  const [name, setName] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [bio, setBio] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [sortOrder, setSortOrder] = useState(0);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCandidates = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "18",
      });
      if (search.trim()) qs.set("search", search.trim());
      const res = await fetch(`/api/admin/candidates?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setCandidates(json.candidates ?? []);
        if (json.pagination) setPagination(json.pagination);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    loadCandidates();
  }, [loadCandidates]);

  async function handleToggleActive(c: Candidate) {
    const res = await fetch(`/api/admin/candidates/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !c.isActive }),
    });
    if (res.ok) {
      await loadCandidates();
    }
  }

  function openCreate() {
    setEditing(null);
    setName("");
    setSubtitle("");
    setBio("");
    setPhotoUrl("");
    setSortOrder(candidates.length + 1);
    setError(null);
    setModalOpen(true);
  }

  function openEdit(c: Candidate) {
    setEditing(c);
    setName(c.name);
    setSubtitle(c.subtitle);
    setBio(c.bio);
    setPhotoUrl(c.photoUrl);
    setSortOrder(c.sortOrder);
    setError(null);
    setModalOpen(true);
  }

  async function handleFileUpload(file: File) {
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo subir la imagen.");
        return;
      }
      setPhotoUrl(json.url);
    } catch {
      setError("Error al subir la fotografía.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!photoUrl.trim()) {
      setError("Sube una fotografía o indica una URL de imagen válida.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        subtitle: subtitle.trim(),
        bio: bio.trim(),
        photoUrl: photoUrl.trim(),
        sortOrder: Number(sortOrder) || 0,
      };

      const res = await fetch(
        editing ? `/api/admin/candidates/${editing.id}` : "/api/admin/candidates",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo guardar el participante.");
        return;
      }

      setModalOpen(false);
      await loadCandidates();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(c: Candidate) {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar a "${c.name}"? Si ya tiene votos en el historial se archivará para conservar los registros.`
      )
    ) {
      return;
    }

    const res = await fetch(`/api/admin/candidates/${c.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadCandidates();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold gala-gold-text sm:text-3xl">
            Participantes de la Gala
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Administra los nombres, categorías y fotografías de los famosos que
            competirán por el voto del público.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="gala-gold-btn inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold"
        >
          <Plus className="h-4 w-4" />
          <span>Nuevo Participante</span>
        </button>
      </div>

      {/* Search bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar participante..."
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950/80 py-2.5 pl-9 pr-3 text-xs text-zinc-100 outline-none focus:border-amber-400"
          />
        </div>
        <span className="text-xs text-zinc-400">
          {pagination.total} participante(s) registrados
        </span>
      </div>

      {loading ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
        </div>
      ) : candidates.length === 0 ? (
        <div className="gala-card rounded-3xl p-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30">
            <UserPlus className="h-6 w-6" />
          </div>
          <h2 className="font-display mt-4 text-xl font-bold text-amber-50">
            Aún no hay participantes registrados
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
            Agrega a los candidatos con sus mejores fotografías para incluirlos en
            las encuestas de LA VASA DE LOS FAMOSOS 2026.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="gala-gold-btn mt-6 inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold"
          >
            <Plus className="h-4 w-4" />
            <span>Agregar primer participante</span>
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {candidates.map((c) => {
            const theme = getCharacterTheme(c.name, c.photoUrl);
            const isCutout = isCutoutCharacterImage(c.photoUrl);
            return (
              <div
                key={c.id}
                className={`group overflow-hidden rounded-[1.75rem] border-2 shadow-xl transition ${theme.cardBg} ${theme.cardBorder}`}
              >
                <div
                  className="relative flex aspect-[3/4] w-full items-end justify-center overflow-hidden p-3"
                  style={{ background: theme.stageAura }}
                >
                  <img
                    src={c.photoUrl}
                    alt={c.name}
                    className={`h-full w-full transition duration-500 group-hover:scale-105 ${
                      isCutout
                        ? "object-contain object-bottom drop-shadow-[0_12px_22px_rgba(0,0,0,0.65)]"
                        : "rounded-xl object-cover object-top"
                    }`}
                  />
                  <span className="absolute left-3 top-3 rounded-full border border-white/20 bg-[#04091E]/75 px-2.5 py-0.5 text-[11px] font-bold text-cyan-100 backdrop-blur-md">
                    #{c.sortOrder}
                  </span>
                  <span
                    className={`absolute right-3 top-3 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md ${
                      c.isActive
                        ? "border border-emerald-400/50 bg-emerald-950/75 text-emerald-200"
                        : "border border-slate-500 bg-slate-900/80 text-slate-300"
                    }`}
                  >
                    {c.isActive ? "Activo" : "Inactivo"}
                  </span>
                </div>

                <div className="border-t border-white/10 bg-[#04091D]/85 p-4">
                  <h3
                    className={`font-display text-lg font-black leading-tight ${theme.nameGradient}`}
                  >
                    {c.name}
                  </h3>
                  {c.subtitle && (
                    <p className="mt-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-200/80">
                      {c.subtitle}
                    </p>
                  )}
                  {c.bio && (
                    <p className="mt-1.5 line-clamp-2 text-xs text-sky-200/70">
                      {c.bio}
                    </p>
                  )}

                  <div className="mt-4 flex items-center gap-2 border-t border-white/10 pt-3.5">
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-cyan-400/30 bg-blue-950/70 py-2 text-xs font-bold text-sky-100 hover:border-cyan-300"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(c)}
                      title={
                        c.isActive
                          ? "Desactivar participante"
                          : "Activar participante"
                      }
                      className={`inline-flex cursor-pointer items-center justify-center rounded-xl border px-3 py-2 text-xs font-semibold ${
                        c.isActive
                          ? "border-cyan-400/35 bg-cyan-500/15 text-cyan-200"
                          : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(c)}
                      className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-rose-500/35 bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-950/70"
                      aria-label={`Eliminar a ${c.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950/60 px-4 py-3 text-xs text-zinc-400">
          <span>
            Página {pagination.page} de {pagination.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Anterior</span>
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() =>
                setPage((p) => Math.min(pagination.totalPages, p + 1))
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200 disabled:opacity-40"
            >
              <span>Siguiente</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Modal Create / Edit */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="gala-card max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <h2 className="font-display text-xl font-bold text-amber-50">
                {editing ? "Editar Participante" : "Nuevo Participante"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              {/* Photo Upload + Preview */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  Fotografía del candidato
                </label>

                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-amber-400/25 bg-zinc-900">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt="Vista previa"
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <ImageIcon className="h-8 w-8 text-zinc-600" />
                    )}
                  </div>

                  <div className="flex-1 space-y-2.5">
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-amber-400/40 bg-amber-400/5 px-4 py-3 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/15">
                      {uploading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Subiendo foto...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="h-4 w-4" />
                          <span>Subir foto (JPG, PNG, WebP • máx 5MB)</span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={uploading}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleFileUpload(f);
                        }}
                      />
                    </label>

                    <input
                      type="text"
                      value={photoUrl}
                      onChange={(e) => setPhotoUrl(e.target.value)}
                      placeholder="O pega la URL de la fotografía (https://...)"
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-950/80 px-3.5 py-2 text-xs text-zinc-200 placeholder-zinc-500 outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Sofía Mendoza"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950/80 px-4 py-2.5 text-sm text-zinc-100 outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                    Apodo / Área (opcional)
                  </label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Ej. La Reina del Drama"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950/80 px-4 py-2.5 text-sm text-zinc-100 outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                    Orden
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950/80 px-4 py-2.5 text-sm text-zinc-100 outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  Frase o descripción breve (opcional)
                </label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Ej. Nominada por mejor momento en la gala"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950/80 px-4 py-2.5 text-sm text-zinc-100 outline-none focus:border-amber-400"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-2.5 text-xs text-red-200">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="gala-gold-btn inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{editing ? "Guardar Cambios" : "Crear Participante"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
