
'use client';

import { FormEvent, useEffect, useState } from 'react';

type Category = {
  id: string;
  nom: string;
};

type User = {
  id: string;
  nom: string;
  email: string;
  role: 'UTILISATEUR' | 'TECHNICIEN' | 'ADMINISTRATEUR';
  categories?: Category[];
};

type Props = {
  request: (path: string, options?: RequestInit) => Promise<any>;
  categories: Category[];
  onRefresh: () => Promise<void>;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
};

export default function UsersManagement({
  request,
  categories,
  onRefresh,
  onNotice,
  onError,
}: Props) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);

  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<User['role']>('UTILISATEUR');
  const [categoryIds, setCategoryIds] = useState<string[]>([]);

  async function loadUsers() {
    setLoading(true);
    try {
      setUsers(await request('/users'));
    } catch (e: any) {
      onError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, [request]);

  function resetForm() {
    setEditing(null);
    setNom('');
    setEmail('');
    setPassword('');
    setRole('UTILISATEUR');
    setCategoryIds([]);
  }

  function startEdit(user: User) {
    setEditing(user);
    setNom(user.nom);
    setEmail(user.email);
    setPassword('');
    setRole(user.role);
    setCategoryIds((user.categories || []).map(c => c.id));
  }

  async function saveUser(e: FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const body: any = { nom, email, role };

      if (password.trim()) {
        body.motDePasse = password;
      }

      if (!editing && !password.trim()) {
        throw new Error('Le mot de passe est obligatoire pour créer un compte.');
      }

      const saved = await request(
        editing ? `/users/${editing.id}` : '/users',
        {
          method: editing ? 'PATCH' : 'POST',
          body: JSON.stringify(body),
        }
      );

      if (role === 'TECHNICIEN') {
        await request(`/users/${saved.id}/categories`, {
          method: 'PUT',
          body: JSON.stringify({ categorieIds: categoryIds }),
        });
      }

      resetForm();
      await loadUsers();
      await onRefresh();
      onNotice(editing ? 'Compte modifié avec succès.' : 'Compte créé avec succès.');
    } catch (e: any) {
      onError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function deleteUser(user: User) {
    if (!window.confirm(`Supprimer le compte de ${user.nom} ?`)) return;

    setLoading(true);
    try {
      await request(`/users/${user.id}`, { method: 'DELETE' });
      await loadUsers();
      await onRefresh();
      onNotice('Compte supprimé avec succès.');
      if (editing?.id === user.id) resetForm();
    } catch (e: any) {
      onError(e.message);
    } finally {
      setLoading(false);
    }
  }

  function toggleCategory(id: string) {
    setCategoryIds(current =>
      current.includes(id)
        ? current.filter(item => item !== id)
        : [...current, id]
    );
  }

  return (
    <div className="users-management">
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>{editing ? 'Modifier un compte' : 'Créer un compte'}</h2>
            <p className="muted">
              Gestion des utilisateurs, techniciens et administrateurs.
            </p>
          </div>
          {editing && (
            <button type="button" className="secondary" onClick={resetForm}>
              Annuler
            </button>
          )}
        </div>

        <form className="user-form" onSubmit={saveUser}>
          <div className="form-grid">
            <div>
              <label>Nom complet</label>
              <input required minLength={2} maxLength={150}
                value={nom} onChange={e => setNom(e.target.value)}
                placeholder="Nom et prénom" />
            </div>

            <div>
              <label>Adresse e-mail</label>
              <input required type="email" maxLength={255}
                value={email} onChange={e => setEmail(e.target.value)}
                placeholder="nom@entreprise.com" />
            </div>

            <div>
              <label>
                {editing ? 'Nouveau mot de passe (facultatif)' : 'Mot de passe'}
              </label>
              <input
                type="password"
                minLength={8}
                maxLength={72}
                required={!editing}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={editing ? 'Laisser vide pour conserver' : '8 caractères minimum'}
              />
            </div>

            <div>
              <label>Rôle</label>
              <select value={role}
                onChange={e => setRole(e.target.value as User['role'])}>
                <option value="UTILISATEUR">Utilisateur</option>
                <option value="TECHNICIEN">Technicien</option>
                <option value="ADMINISTRATEUR">Administrateur</option>
              </select>
            </div>
          </div>

          {role === 'TECHNICIEN' && (
            <div className="technician-categories">
              <label>Catégories prises en charge</label>
              {categories.length === 0 ? (
                <p className="muted">Aucune catégorie disponible.</p>
              ) : (
                <div className="category-checkboxes">
                  {categories.map(category => (
                    <label key={category.id} className="category-option">
                      <input
                        type="checkbox"
                        checked={categoryIds.includes(category.id)}
                        onChange={() => toggleCategory(category.id)}
                      />
                      {category.nom}
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="form-actions">
            <button type="submit" className="primary" disabled={loading}>
              {loading ? 'Enregistrement...' : editing ? 'Enregistrer les modifications' : 'Créer le compte'}
            </button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Comptes de la plateforme</h2>
            <p className="muted">{users.length} compte(s) enregistré(s).</p>
          </div>
          <button className="icon-button" onClick={loadUsers} disabled={loading}>
            Actualiser
          </button>
        </div>

        {loading && users.length === 0 ? (
          <p className="muted">Chargement des comptes...</p>
        ) : users.length === 0 ? (
          <div className="empty">Aucun compte trouvé.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>NOM</th>
                  <th>E-MAIL</th>
                  <th>RÔLE</th>
                  <th>CATÉGORIES</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {users.map(user => (
                  <tr key={user.id}>
                    <td><b>{user.nom}</b></td>
                    <td>{user.email}</td>
                    <td>{user.role.replace('_', ' ')}</td>
                    <td>
                      {user.role === 'TECHNICIEN'
                        ? (user.categories || []).map(c => c.nom).join(', ') || 'Aucune'
                        : '—'}
                    </td>
                    <td>
                      <button className="text-button" onClick={() => startEdit(user)}>
                        Modifier
                      </button>
                      {' '}
                      <button className="text-button danger-text" onClick={() => deleteUser(user)}>
                        Supprimer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
