'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import UsersManagement from './components/users-management';

type User = { id: string; nom: string; email: string; role: 'UTILISATEUR'|'TECHNICIEN'|'ADMINISTRATEUR'; droits?: unknown };
type Category = { id: string; nom: string };
type Attachment = { id: string; nomFichier: string; typeMime: string; taille: number };
type Ticket = { id: string; titre: string; description: string; etat: string; priorite: string; dateCreation: string; categorie?: Category; createur?: User; technicienAssigne?: User | null; commentaires?: any[]; historique?: any[]; piecesJointes?: Attachment[] };
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api').replace(/\/$/, '');

export default function Home() {
  const [token, setToken] = useState('');
  const [user, setUser] = useState<User|null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [technicians, setTechnicians] = useState<User[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [selected, setSelected] = useState<Ticket|null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState('MOYENNE');
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [detailFiles, setDetailFiles] = useState<File[]>([]);
  const [comment, setComment] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [assignmentId, setAssignmentId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState('tickets');
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketStatus, setTicketStatus] = useState('TOUS');
  const [ticketPriority, setTicketPriority] = useState('TOUTES');
  const [ticketCategory, setTicketCategory] = useState('TOUTES');

  const request = useCallback(async (path: string, options: RequestInit = {}) => {
    const headers = new Headers(options.headers || {});
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
    const response = await fetch(`${API}${path}`, { ...options, headers, cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(Array.isArray(data.message) ? data.message.join(', ') : data.message || `Erreur HTTP ${response.status}`);
    return data;
  }, [token]);

  const refresh = useCallback(async (currentUser = user) => {
    if (!currentUser || !token) return;
    const [cats] = await Promise.all([request('/categories')]);
    setCategories(cats);
    if (currentUser.role === 'UTILISATEUR' || currentUser.role === 'TECHNICIEN') {
      setTickets(await request('/tickets/mine'));
    } else {
      setTickets(await request('/tickets'));
    }
    if (currentUser.role === 'ADMINISTRATEUR') {
      const [s, techs] = await Promise.all([request('/stats/dashboard'), request('/users/technicians')]);
      setStats(s); setTechnicians(techs);
    }
  }, [request, token, user]);

  useEffect(() => {
    const saved = localStorage.getItem('helpdesk_token');
    const savedUser = localStorage.getItem('helpdesk_user');
    if (saved && savedUser) { setToken(saved); setUser(JSON.parse(savedUser)); }
  }, []);
  useEffect(() => { if (token && user) refresh().catch(e => setError(e.message)); }, [token, user, refresh]);

  async function login(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const result = await request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      setToken(result.accessToken); setUser(result.user);
      localStorage.setItem('helpdesk_token', result.accessToken); localStorage.setItem('helpdesk_user', JSON.stringify(result.user));
      setNotice(`Bienvenue ${result.user.nom}`);
    } catch (e:any) { setError(e.message); } finally { setBusy(false); }
  }
  function logout() { localStorage.removeItem('helpdesk_token'); localStorage.removeItem('helpdesk_user'); setToken(''); setUser(null); setTickets([]); setSelected(null); setStats(null); }
  async function createTicket(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { const created = await request('/tickets', { method:'POST', body:JSON.stringify({ titre:title, description, categorieId:categoryId, priorite:priority }) }); for (const file of newFiles) { const form = new FormData(); form.append('file', file); await request(`/tickets/${created.id}/pieces-jointes`, { method:'POST', body:form }); } setTitle(''); setDescription(''); setNewFiles([]); setNotice('Ticket créé avec succès'); await refresh(); setTab('tickets'); }
    catch(e:any){setError(e.message)} finally{setBusy(false)}
  }
  async function act(path: string, method='PATCH', body?:any) {
    setBusy(true); setError('');
    try { const result = await request(path, { method, ...(body ? {body:JSON.stringify(body)} : {}) }); setNotice('Opération effectuée'); await refresh(); if (result?.id) setSelected(result); else if (selected) setSelected(await request(`/tickets/${selected.id}`)); }
    catch(e:any){setError(e.message)} finally{setBusy(false)}
  }
  async function openTicket(ticket: Ticket) { try { setSelected(await request(`/tickets/${ticket.id}`)); } catch(e:any){setError(e.message)} }
  async function uploadDetailFiles() {
    if (!selected || !detailFiles.length) return;
    setBusy(true); setError('');
    try {
      for (const file of detailFiles) {
        const form = new FormData(); form.append('file', file);
        await request(`/tickets/${selected.id}/pieces-jointes`, { method: 'POST', body: form });
      }
      setDetailFiles([]);
      setSelected(await request(`/tickets/${selected.id}`));
      setNotice('Pièce(s) jointe(s) ajoutée(s) avec succès');
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function downloadAttachment(file: Attachment) {
    if (!selected) return;
    try {
      const response = await fetch(`${API}/tickets/${selected.id}/pieces-jointes/${file.id}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error('Téléchargement impossible');
      const blob = await response.blob(); const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = file.nomFichier;
      document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    } catch (e: any) { setError(e.message); }
  }

  async function addComment(e: FormEvent) { e.preventDefault(); if(!selected || !comment.trim()) return; await act(`/tickets/${selected.id}/commentaires`, 'POST', {contenu:comment}); setComment(''); }
  async function addCategory(e: FormEvent) { e.preventDefault(); if (!newCategory.trim()) return; await act('/categories','POST',{nom:newCategory.trim()}); setNewCategory(''); }
  async function saveCategory(e: FormEvent) { e.preventDefault(); if (!editingCategory || !editingCategory.nom.trim()) return; await act(`/categories/${editingCategory.id}`,'PATCH',{nom:editingCategory.nom.trim()}); setEditingCategory(null); }
  async function deleteCategory(category: Category) { if (!window.confirm(`Supprimer la catégorie « ${category.nom} » ?`)) return; await act(`/categories/${category.id}`,'DELETE'); }
  async function rejectTicket() { if (!selected) return; const commentaire = window.prompt('Motif du rejet (facultatif) :') || ''; await act(`/tickets/${selected.id}/rejeter`,'PATCH',{commentaire}); }
  async function assignTicket() { if (!selected || !assignmentId) return; const path = selected.technicienAssigne ? 'reaffecter' : 'assigner'; await act(`/tickets/${selected.id}/${path}`,'PATCH',{technicienId:assignmentId}); setAssignmentId(''); }


  const titleLabel = useMemo(() => user?.role === 'UTILISATEUR' ? 'Mes demandes' : user?.role === 'TECHNICIEN' ? 'Mes tickets' : 'Tous les tickets', [user]);
  const filteredTickets = useMemo(() => {
    const query = ticketSearch.trim().toLocaleLowerCase('fr');
    return tickets.filter((ticket) => {
      const matchesSearch = !query || [ticket.titre, ticket.description, ticket.createur?.nom, ticket.technicienAssigne?.nom, ticket.categorie?.nom].some((value) => String(value || '').toLocaleLowerCase('fr').includes(query));
      const matchesStatus = ticketStatus === 'TOUS' || ticket.etat === ticketStatus;
      const matchesPriority = ticketPriority === 'TOUTES' || ticket.priorite === ticketPriority;
      const matchesCategory = ticketCategory === 'TOUTES' || ticket.categorie?.id === ticketCategory;
      return matchesSearch && matchesStatus && matchesPriority && matchesCategory;
    });
  }, [tickets, ticketSearch, ticketStatus, ticketPriority, ticketCategory]);
  const dashboardKpi = stats?.kpi || {};
  const dashboardTotal = Number(dashboardKpi.totalTickets ?? tickets.length);
  const statusRows = Object.entries(stats?.statusDistribution || {}) as [string, number][];
  const priorityRows = Object.entries(stats?.priorityDistribution || {}) as [string, number][];
  const categoryRows = (stats?.categoryDistribution || []) as { id: string; name: string; count: number }[];
  const technicianRows = (stats?.technicianWorkload || []) as { id: string; name: string; email: string; activeTickets: number; resolvedTickets: number }[];
  const statusMax = Math.max(1, ...statusRows.map(([, value]) => Number(value)));
  const priorityMax = Math.max(1, ...priorityRows.map(([, value]) => Number(value)));
  const categoryMax = Math.max(1, ...categoryRows.map((item) => Number(item.count)));
  const activeTechnicians = technicianRows.filter((item) => item.activeTickets > 0).length;
  const recentActivities = (stats?.recentActivities || []) as { id: string; authorName: string; authorRole?: string | null; content: string; ticketTitle?: string; createdAt?: string }[];

  if (!user) return <main className="login-page"><div className="login-brand"><div className="brand-mark">H</div><div><b>HelpDesk<span>Cloud</span></b><small>PLATEFORME DE SUPPORT IT</small></div></div><section className="login-card"><div className="eyebrow">ESPACE DE TRAVAIL</div><h1>Bon retour.</h1><p>Connectez-vous pour accéder à votre espace de support.</p><form onSubmit={login}><label>Adresse e-mail</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="nom@entreprise.com"/><label>Mot de passe</label><input type="password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Votre mot de passe"/><button disabled={busy}>{busy?'Connexion…':'Se connecter'} <span>→</span></button></form>{error&&<div className="alert error">{error}</div>}<div className="login-foot">HelpDesk Cloud · Portail de support informatique</div></section></main>;

  return <main className="app-shell"><aside className="sidebar"><div className="side-brand"><div className="brand-mark">H</div><div><b>HelpDesk<span>Cloud</span></b><small>SUPPORT IT</small></div></div><div className="workspace-label">ESPACE DE TRAVAIL</div><button className={tab==='tickets'?'nav-item active':'nav-item'} onClick={()=>{setTab('tickets');setSelected(null)}}>▦ <span>{titleLabel}</span></button>{user.role==='UTILISATEUR'&&<button className={tab==='create'?'nav-item active':'nav-item'} onClick={()=>setTab('create')}>＋ <span>Nouvelle demande</span></button>}{user.role==='ADMINISTRATEUR'&&<><button className={tab==='stats'?'nav-item active':'nav-item'} onClick={()=>setTab('stats')}>▥ <span>Vue d'ensemble</span></button><button className={tab==='categories'?'nav-item active':'nav-item'} onClick={()=>setTab('categories')}>◇ <span>Catégories</span></button><button className={tab==='users'?'nav-item active':'nav-item'} onClick={()=>setTab('users')}>♙ <span>Gestion des comptes</span></button></>}<div className="side-bottom"><div className="user-chip"><div className="avatar">{user.nom?.[0]?.toUpperCase()}</div><div><b>{user.nom}</b><small>{user.role.replace('_',' ')}</small></div></div><button className="logout" onClick={logout}>↪ Déconnexion</button></div></aside>
  <section className="main-area"><header className="topbar"><div><span className="crumb">HelpDesk Cloud</span><span className="slash">/</span><b>{tab==='create'?'Nouvelle demande':tab==='stats'?'Vue d’ensemble':tab==='categories'?'Catégories':tab==='users'?'Gestion des comptes':titleLabel}</b></div><div className="top-user"><span className="online-dot"/> Système opérationnel</div></header><div className="content"><div className="welcome-row"><div><div className="eyebrow">TABLEAU DE BORD</div><h1>{tab==='create'?'Créer un ticket':tab==='stats'?'Vue d’ensemble':tab==='categories'?'Gestion des catégories':tab==='users'?'Gestion des comptes':`Bonjour, ${user.nom.split(' ')[0]}`}</h1><p>{tab==='create'?'Décrivez votre problème, notre équipe vous répondra.':tab==='stats'?'Suivez l’activité et les performances du support.':tab==='categories'?'Organisez les demandes par catégorie.':tab==='users'?'Créez, modifiez et gérez les comptes de la plateforme.':'Voici le suivi de vos demandes de support.'}</p></div>{user.role==='UTILISATEUR'&&tab==='tickets'&&<button className="primary" onClick={()=>setTab('create')}>＋ Nouvelle demande</button>}</div>
  {error&&<div className="alert error">{error}<button onClick={()=>setError('')}>×</button></div>}{notice&&<div className="alert success">{notice}<button onClick={()=>setNotice('')}>×</button></div>}
  {tab==='create'&&<section className="panel form-panel"><h2>Informations du ticket</h2><p className="muted">Les champs marqués * sont obligatoires.</p><form onSubmit={createTicket} className="ticket-form"><label>Titre *</label><input required value={title} onChange={e=>setTitle(e.target.value)} placeholder="Ex. : Problème de connexion au réseau"/><label>Description *</label><textarea required rows={5} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Décrivez le problème et les étapes déjà essayées…"/><div className="form-grid"><div><label>Catégorie *</label><select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Choisir une catégorie</option>{categories.map(c=><option key={c.id} value={c.id}>{c.nom}</option>)}</select></div><div><label>Priorité</label><select value={priority} onChange={e=>setPriority(e.target.value)}>{['BASSE','MOYENNE','HAUTE','URGENTE'].map(p=><option key={p}>{p}</option>)}</select></div></div><div className="attachment-picker"><div className="attachment-picker-copy"><b>Ajouter des pièces jointes</b><small>PDF, images, Word, Excel ou PowerPoint · 10 Mo maximum par fichier</small></div><label className="file-picker-button">＋ Choisir des fichiers<input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.doc,.docx,.xls,.xlsx,.ppt,.pptx" onChange={e=>setNewFiles(Array.from(e.target.files||[]))}/></label>{newFiles.length>0&&<div className="selected-file-list">{newFiles.map((f,i)=><span key={`${f.name}-${i}`}>▤ {f.name} <small>({(f.size/1024/1024).toFixed(1)} Mo)</small></span>)}</div>}</div><div className="form-actions"><button type="button" className="secondary" onClick={()=>setTab('tickets')}>Annuler</button><button className="primary" disabled={busy||!categories.length}> {busy?'Envoi…':'Envoyer la demande →'}</button></div>{!categories.length&&<p className="muted">Aucune catégorie disponible. Demandez à l’administrateur d’en créer une.</p>}</form></section>}
  {tab==='tickets'&&<><div className="metric-strip"><div className="metric"><span>Total affiché</span><b>{tickets.length}</b><small>{user.role==='TECHNICIEN'?'Tickets qui vous sont assignés':'Tickets accessibles'}</small></div><div className="metric"><span>{user.role==='TECHNICIEN'?'À démarrer':'Ouverts'}</span><b>{tickets.filter(t=>t.etat==='OUVERT'||t.etat==='APPROUVE').length}</b><small>{user.role==='TECHNICIEN'?'Tickets assignés en attente':'En attente de prise en charge'}</small></div><div className="metric"><span>En cours</span><b>{tickets.filter(t=>t.etat==='EN_COURS').length}</b><small>En cours de traitement</small></div><div className="metric"><span>Résolus</span><b>{tickets.filter(t=>t.etat==='RESOLU'||t.etat==='CLOS').length}</b><small>Traitement terminé</small></div></div><section className="panel"><div className="panel-head"><div><h2>{titleLabel}</h2><p className="muted">Consultez les demandes et leur état d’avancement.</p></div><button className="icon-button" onClick={()=>refresh()}>↻ Actualiser</button></div>{tickets.length===0?<div className="empty"><div>▤</div><b>Aucun ticket pour le moment</b><p>Les demandes apparaîtront ici dès leur création.</p></div>:<><div className="ticket-toolbar"><div className="ticket-search"><span>⌕</span><input aria-label="Rechercher un ticket" value={ticketSearch} onChange={e=>setTicketSearch(e.target.value)} placeholder="Rechercher par titre, demandeur, technicien…"/></div><select aria-label="Filtrer par statut" value={ticketStatus} onChange={e=>setTicketStatus(e.target.value)}><option value="TOUS">Tous les statuts</option>{['OUVERT','APPROUVE','EN_COURS','RESOLU','CLOS','REJETE'].map(value=><option key={value} value={value}>{value.replace('_',' ')}</option>)}</select><select aria-label="Filtrer par priorité" value={ticketPriority} onChange={e=>setTicketPriority(e.target.value)}><option value="TOUTES">Toutes les priorités</option>{['BASSE','MOYENNE','HAUTE','URGENTE'].map(value=><option key={value} value={value}>{value}</option>)}</select><select aria-label="Filtrer par catégorie" value={ticketCategory} onChange={e=>setTicketCategory(e.target.value)}><option value="TOUTES">Toutes les catégories</option>{categories.map(category=><option key={category.id} value={category.id}>{category.nom}</option>)}</select><button type="button" className="ticket-reset" onClick={()=>{setTicketSearch('');setTicketStatus('TOUS');setTicketPriority('TOUTES');setTicketCategory('TOUTES')}}>Réinitialiser</button></div><div className="ticket-results"><span><b>{filteredTickets.length}</b> résultat{filteredTickets.length>1?'s':''}</span><span>{tickets.length} ticket{tickets.length>1?'s':''} au total</span></div>{filteredTickets.length===0?<div className="empty filtered-empty"><div>⌕</div><b>Aucun résultat</b><p>Modifiez vos critères ou réinitialisez les filtres.</p></div>:<div className="table-wrap"><table className="tickets-table"><thead><tr><th>DEMANDE</th><th>CATÉGORIE</th><th>CRÉÉ LE</th><th>PRIORITÉ</th><th>STATUT</th><th></th></tr></thead><tbody>{filteredTickets.map(t=><tr key={t.id}><td><b>{t.titre}</b><small className="subline">{t.createur?.nom||'—'}</small></td><td><span className="ticket-category">{t.categorie?.nom||'—'}</span></td><td>{new Date(t.dateCreation).toLocaleDateString('fr-FR')}</td><td><span className={`priority ${t.priorite?.toLowerCase()}`}>{t.priorite}</span></td><td><span className={`status ${t.etat?.toLowerCase()}`}>{t.etat?.replace('_',' ')}</span></td><td><button className="text-button" onClick={()=>openTicket(t)}>Détails <span>→</span></button></td></tr>)}</tbody></table></div>}</>}</section></>}
  {tab==='stats'&&<div className="dashboard-page">
    <div className="dashboard-toolbar">
      <div><span className="dashboard-live"><i/> DONNÉES EN DIRECT</span><span className="dashboard-updated">Vue administrateur · Indicateurs de support</span></div>
      <button className="dashboard-refresh" onClick={()=>refresh()} disabled={busy}>↻ Actualiser les données</button>
    </div>
    <div className="dashboard-kpis">
      <article className="dashboard-kpi kpi-total"><div className="kpi-top"><span className="kpi-icon">▦</span><span className="kpi-tag">GLOBAL</span></div><span className="kpi-label">Total des tickets</span><strong>{dashboardTotal}</strong><small>Toutes les demandes enregistrées</small><div className="kpi-decoration"/></article>
      <article className="dashboard-kpi kpi-open"><div className="kpi-top"><span className="kpi-icon">◷</span><span className="kpi-tag">À TRAITER</span></div><span className="kpi-label">Tickets ouverts</span><strong>{dashboardKpi.openTickets ?? 0}</strong><small>En attente de validation</small><div className="kpi-decoration"/></article>
      <article className="dashboard-kpi kpi-progress"><div className="kpi-top"><span className="kpi-icon">↗</span><span className="kpi-tag">EN COURS</span></div><span className="kpi-label">En traitement</span><strong>{dashboardKpi.inProgressTickets ?? 0}</strong><small>Pris en charge par l'équipe</small><div className="kpi-decoration"/></article>
      <article className="dashboard-kpi kpi-done"><div className="kpi-top"><span className="kpi-icon">✓</span><span className="kpi-tag">TERMINÉS</span></div><span className="kpi-label">Résolus et clôturés</span><strong>{Number(dashboardKpi.resolvedTickets || 0) + Number(dashboardKpi.closedTickets || 0)}</strong><small>Demandes traitées</small><div className="kpi-decoration"/></article>
    </div>
    <div className="dashboard-section-heading"><div><span className="eyebrow">ANALYSE DE L'ACTIVITÉ</span><h2>Vue globale du support</h2><p>Suivez les volumes, les priorités et la répartition du travail.</p></div><div className="dashboard-total-pill"><b>{dashboardTotal}</b><span>tickets au total</span></div></div>
    <div className="dashboard-analytics-grid">
      <section className="dashboard-card dashboard-status-card"><div className="dashboard-card-head"><div><span className="dashboard-card-icon purple">◉</span><div><h3>Répartition par statut</h3><p>État actuel des demandes</p></div></div><span className="dashboard-card-caption">{dashboardTotal} tickets</span></div>
        <div className="status-visual"><div className="status-donut" style={{background:`conic-gradient(#f5b84b 0 ${(Number(stats?.statusDistribution?.OUVERT || 0)/Math.max(1,dashboardTotal))*100}%, #5797ed ${(Number(stats?.statusDistribution?.OUVERT || 0)/Math.max(1,dashboardTotal))*100}% ${((Number(stats?.statusDistribution?.OUVERT || 0)+Number(stats?.statusDistribution?.EN_COURS || 0))/Math.max(1,dashboardTotal))*100}%, #36b89a ${((Number(stats?.statusDistribution?.OUVERT || 0)+Number(stats?.statusDistribution?.EN_COURS || 0))/Math.max(1,dashboardTotal))*100}% ${((Number(stats?.statusDistribution?.OUVERT || 0)+Number(stats?.statusDistribution?.EN_COURS || 0)+Number(stats?.statusDistribution?.RESOLU || 0))/Math.max(1,dashboardTotal))*100}%, #a8b3c4 ${((Number(stats?.statusDistribution?.OUVERT || 0)+Number(stats?.statusDistribution?.EN_COURS || 0)+Number(stats?.statusDistribution?.RESOLU || 0))/Math.max(1,dashboardTotal))*100}% 100%)`}}><div><b>{dashboardTotal}</b><span>Tickets</span></div></div><div className="status-legend">{statusRows.map(([name,count])=><div className="legend-row" key={name}><span className={`legend-dot status-dot-${name.toLowerCase()}`}/><span>{name.replace('_',' ')}</span><b>{count}</b><small>{dashboardTotal ? Math.round(Number(count)/dashboardTotal*100) : 0}%</small></div>)}</div></div>
      </section>
      <section className="dashboard-card"><div className="dashboard-card-head"><div><span className="dashboard-card-icon orange">⚑</span><div><h3>Tickets par priorité</h3><p>Niveau d'urgence des demandes</p></div></div></div><div className="dashboard-bars">{priorityRows.map(([name,count])=><div className="bar-item" key={name}><div className="bar-label"><span>{name}</span><b>{count}</b></div><div className="bar-track"><div className={`bar-fill priority-fill-${name.toLowerCase()}`} style={{width:`${Number(count)/priorityMax*100}%`}}/></div></div>)}</div></section>
      <section className="dashboard-card"><div className="dashboard-card-head"><div><span className="dashboard-card-icon blue">▤</span><div><h3>Tickets par catégorie</h3><p>Volume des demandes par domaine</p></div></div></div>{categoryRows.length===0?<div className="dashboard-empty">Aucune catégorie disponible.</div>:<div className="dashboard-bars">{categoryRows.map((item,index)=><div className="bar-item" key={item.id}><div className="bar-label"><span>{item.name}</span><b>{item.count}</b></div><div className="bar-track"><div className={`bar-fill category-fill category-color-${index%5}`} style={{width:`${Number(item.count)/categoryMax*100}%`}}/></div></div>)}</div>}</section>
      <section className="dashboard-card workload-card"><div className="dashboard-card-head"><div><span className="dashboard-card-icon green">♙</span><div><h3>Charge des techniciens</h3><p>Répartition des tickets attribués</p></div></div><span className="workload-count">{activeTechnicians} actifs</span></div>{technicianRows.length===0?<div className="dashboard-empty">Aucun technicien enregistré.</div>:<div className="technician-list">{technicianRows.map((tech)=>{const total=tech.activeTickets+tech.resolvedTickets;const ratio=total?Math.round(tech.activeTickets/total*100):0;return <div className="technician-row" key={tech.id}><div className="technician-avatar">{tech.name?.split(' ').map((part)=>part[0]).slice(0,2).join('').toUpperCase()}</div><div className="technician-main"><div className="technician-name"><b>{tech.name}</b><span>{tech.activeTickets} actif{tech.activeTickets>1?'s':''}</span></div><small>{tech.email}</small><div className="technician-track"><div style={{width:`${ratio}%`}}/></div></div><div className="technician-completed"><b>{tech.resolvedTickets}</b><small>terminés</small></div></div>})}</div>}</section>
    </div>
    <section className="dashboard-card dashboard-activity"><div className="dashboard-card-head"><div><span className="dashboard-card-icon teal">↻</span><div><h3>Activité récente</h3><p>Les derniers commentaires enregistrés sur les tickets</p></div></div><button className="dashboard-link" onClick={()=>{setTab('tickets');refresh()}}>Consulter les tickets <span>→</span></button></div>{recentActivities.length===0?<div className="dashboard-empty">Aucune activité récente pour le moment.</div>:<div className="activity-list">{recentActivities.map((activity)=><div className="activity-row" key={activity.id}><div className="activity-avatar">{activity.authorName?.[0]?.toUpperCase()||'?'}</div><div className="activity-content"><p><b>{activity.authorName}</b> a commenté <strong>{activity.ticketTitle||'un ticket'}</strong></p><span>{activity.content}</span></div><time>{activity.createdAt?new Date(activity.createdAt).toLocaleString('fr-FR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):''}</time></div>)}</div>}</section>
  </div>}
  {tab==='categories'&&<section className="panel"><h2>Gestion des catégories</h2><form className="inline-form" onSubmit={addCategory}><input value={newCategory} onChange={e=>setNewCategory(e.target.value)} required placeholder="Nom de la nouvelle catégorie"/><button className="primary" disabled={busy}>＋ Ajouter</button></form><div className="category-list">{categories.map(c=><div className="category-row" key={c.id}><span>◇</span>{editingCategory?.id===c.id?<form className="inline-form category-edit" onSubmit={saveCategory}><input autoFocus value={editingCategory.nom} onChange={e=>setEditingCategory({...editingCategory,nom:e.target.value})}/><button className="primary" disabled={busy}>Enregistrer</button><button type="button" className="secondary" onClick={()=>setEditingCategory(null)}>Annuler</button></form>:<><b>{c.nom}</b><span className="category-actions"><button className="secondary" onClick={()=>setEditingCategory({...c})}>Modifier</button><button className="danger-button" onClick={()=>deleteCategory(c)} disabled={busy}>Supprimer</button></span></>}</div>)}</div></section>}
  {tab==='users'&&user.role==='ADMINISTRATEUR'&&(
  <UsersManagement
    request={request}
    categories={categories}
    onRefresh={refresh}
    onNotice={setNotice}
    onError={setError}
  />
  )}
  {selected&&<div className="modal-backdrop" onClick={()=>setSelected(null)}><section className="detail-modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">DÉTAIL DU TICKET</div><h2>{selected.titre}</h2></div><button className="close" onClick={()=>setSelected(null)}>×</button></div><div className="detail-meta"><span className={`status ${selected.etat?.toLowerCase()}`}>{selected.etat}</span><span className={`priority ${selected.priorite?.toLowerCase()}`}>{selected.priorite}</span><span>{selected.categorie?.nom}</span></div><p className="detail-description">{selected.description}</p><div className="detail-info"><span>Créé par <b>{selected.createur?.nom||'—'}</b></span><span>Assigné à <b>{selected.technicienAssigne?.nom||'Non assigné'}</b></span></div><section className="attachments-section"><div className="attachments-heading"><div><h3>Pièces jointes</h3><p>Documents et fichiers associés à cette demande</p></div><span className="attachment-count">{(selected.piecesJointes||[]).length} fichier(s)</span></div>{(selected.piecesJointes||[]).length===0?<div className="attachments-empty">Aucun fichier joint à ce ticket.</div>:<div className="attachment-list">{(selected.piecesJointes||[]).map((file)=><div className="attachment-row" key={file.id}><span className="attachment-file-icon">▤</span><div className="attachment-file-info"><b>{file.nomFichier}</b><small>{(file.taille/1024/1024).toFixed(2)} Mo · {file.typeMime}</small></div><button type="button" className="secondary" onClick={()=>downloadAttachment(file)}>Télécharger ↓</button></div>)}</div>}<div className="attachment-upload-line"><label className="file-picker-button">＋ Ajouter des fichiers<input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.doc,.docx,.xls,.xlsx,.ppt,.pptx" onChange={e=>setDetailFiles(Array.from(e.target.files||[]))}/></label>{detailFiles.length>0&&<><span className="attachment-selection">{detailFiles.length} fichier(s) sélectionné(s)</span><button type="button" className="primary" disabled={busy} onClick={uploadDetailFiles}>Envoyer</button></>}</div></section><h3>Commentaires</h3><div className="comments">{(selected.commentaires||[]).length===0?<p className="muted">Aucun commentaire.</p>:(selected.commentaires||[]).map((c:any)=><div className="comment" key={c.id}><b>{c.auteur?.nom||'Utilisateur'}</b><p>{c.contenu}</p></div>)}</div><form className="comment-form" onSubmit={addComment}><input value={comment} onChange={e=>setComment(e.target.value)} placeholder="Écrire un commentaire…"/><button className="primary">Envoyer</button></form>{user.role==='ADMINISTRATEUR'&&<section className="admin-ticket-actions"><h3>Actions administrateur</h3>{selected.etat==='OUVERT'&&<div className="action-row"><button className="primary" onClick={()=>act(`/tickets/${selected.id}/approuver`)} disabled={busy}>Approuver le ticket</button><button className="danger-button" onClick={rejectTicket} disabled={busy}>Rejeter</button></div>}{(selected.etat==='APPROUVE'||selected.technicienAssigne)&&<div className="action-row"><select value={assignmentId} onChange={e=>setAssignmentId(e.target.value)}><option value="">Choisir un technicien</option>{technicians.map(t=><option key={t.id} value={t.id}>{t.nom} — {t.email}</option>)}</select><button className="primary" onClick={assignTicket} disabled={busy||!assignmentId}>{selected.technicienAssigne?'Réaffecter':'Affecter'}</button></div>}</section>}<section className="ticket-history"><h3>Historique du ticket</h3>{(selected.historique||[]).length===0?<p className="muted">Aucune action enregistrée.</p>:<div className="history-list">{(selected.historique||[]).map((entry:any,index:number)=><div className="history-item" key={entry.id||index}><span className="history-marker"/><div><b>{entry.ancienEtat ? entry.ancienEtat.replace('_',' ') : 'Création'} → {entry.nouvelEtat?.replace('_',' ')||'—'}</b>{entry.commentaire&&<p>{entry.commentaire}</p>}<small>{entry.dateAction?new Date(entry.dateAction).toLocaleString('fr-FR'):'Date inconnue'}</small></div></div>)}</div>}</section><div className="detail-actions">{user.role==='TECHNICIEN'&&selected.technicienAssigne?.id===user.id&&(selected.etat==='OUVERT'||selected.etat==='APPROUVE')&&<button className="primary" disabled={busy} onClick={()=>act(`/tickets/${selected.id}/prendre-en-charge`)}>Prendre en charge</button>}{user.role==='TECHNICIEN'&&selected.etat==='EN_COURS'&&selected.technicienAssigne?.id===user.id&&<button className="primary" onClick={()=>act(`/tickets/${selected.id}/resoudre`)}>Marquer comme résolu</button>}{user.role==='UTILISATEUR'&&selected.etat==='RESOLU'&&<button className="primary" onClick={()=>act(`/tickets/${selected.id}/cloturer`)}>Clôturer le ticket</button>}{user.role==='UTILISATEUR'&&(selected.etat==='RESOLU'||selected.etat==='CLOS')&&<button className="secondary" onClick={()=>act(`/tickets/${selected.id}/rouvrir`)}>Rouvrir</button>}</div></section></div>}
  </div></section></main>;
}
