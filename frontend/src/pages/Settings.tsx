import { useEffect, useState } from 'react';
import Swal from '../lib/swal';

interface MetaState {
  email: string;
  password: string;
  bearer_token: string;
}

export default function Settings() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [meta, setMeta] = useState<Partial<MetaState>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/meta')
      .then((r) => r.json())
      .then((data: Partial<MetaState>) => {
        setMeta(data);
        setForm({ email: data.email ?? '', password: '' });
      });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    const body: Record<string, string> = {};
    if (form.email) body.email = form.email;
    if (form.password) body.password = form.password;

    const res = await fetch('/api/meta', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

    const data = (await res.json()) as { ok: boolean; message?: string };
    setLoading(false);

    if (data.ok) {
      Swal.fire({ icon: 'success', title: 'Salvo!', text: data.message ?? 'Configurações salvas com sucesso.', timer: 2500, showConfirmButton: false });
      setForm((f) => ({ ...f, password: '' }));
      fetch('/api/meta').then((r) => r.json()).then(setMeta);
    } else {
      Swal.fire({ icon: 'error', title: 'Erro', text: data.message ?? 'Erro ao salvar.', confirmButtonText: 'Ok' });
    }
  }

  return (
    <div>
      <h1 className="page-title">Configurações</h1>

      <div className="card" style={{ maxWidth: 480 }}>
        <form onSubmit={handleSave}>
          <div className="form-group">
            <label>Email da conta Rocketseat</label>
            <input
              type="email"
              placeholder="seu@email.com"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
          </div>

          <div className="form-group">
            <label>Senha</label>
            <input
              type="password"
              placeholder={meta.bearer_token ? 'Deixe em branco para manter a atual' : 'Sua senha'}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            />
          </div>

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Salvando...' : 'Salvar e autenticar'}
          </button>
        </form>

        {meta.bearer_token && (
          <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
            <p style={{ fontSize: 12, color: 'var(--muted)' }}>
              ✓ Token ativo — a conta está autenticada
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
