import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckSquare,
  Copy,
  MessageCircle,
  Rocket,
  Sparkles,
  Target,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatBRL } from '../../lib/formatters'
import type { Client, ModuleId, Prospect } from '../../types/agency'

interface SoloHubModuleProps {
  clients: Client[]
  prospects: Prospect[]
  onNavigateModule: (moduleId: ModuleId) => void
}

type ScriptScenarioId =
  | 'onboarding_welcome'
  | 'request_access_hostinger_ads'
  | 'billing_reminder'
  | 'report_delivery'
  | 'proposal_followup'
  | 'cold_prospect_audit'

const SCRIPT_SCENARIOS: Array<{
  id: ScriptScenarioId
  label: string
  category: string
}> = [
  { id: 'onboarding_welcome', label: 'Boas-vindas & Briefing', category: 'Onboarding' },
  {
    id: 'request_access_hostinger_ads',
    label: 'Pedir Acessos (Hostinger + Ads + GA4)',
    category: 'Onboarding',
  },
  { id: 'billing_reminder', label: 'Cobrança Amigável do Mês', category: 'Financeiro' },
  { id: 'report_delivery', label: 'Entrega de Relatório Mensal', category: 'Retenção' },
  { id: 'proposal_followup', label: 'Follow-up de Proposta Enviada', category: 'Vendas' },
  { id: 'cold_prospect_audit', label: 'Abordagem de Lead (Auditoria Grátis)', category: 'Vendas' },
]

const SOLO_SOP_STEPS = [
  {
    id: 'sop_domain',
    phase: '1. Infraestrutura (Hostinger)',
    title: 'Registrar/apontar domínio (.com.br) na Hostinger no CPF/CNPJ do cliente + ativar SSL HTTPS',
  },
  {
    id: 'sop_lp',
    phase: '2. Landing Page (CRO)',
    title: 'Publicar dobra principal clara + vitrine/prova social + botão flutuante de WhatsApp com UTM',
  },
  {
    id: 'sop_tags',
    phase: '3. Rastreamento',
    title: 'Instalar Google Tag Manager (GTM), GA4, Evento de Conversão Google Ads e Meta Pixel',
  },
  {
    id: 'sop_ads',
    phase: '4. Google Ads 10/10',
    title: 'Subir exatas/frase de intenção + lista de palavras negativas + restringir cidade ("Presença")',
  },
  {
    id: 'sop_gbp',
    phase: '5. Google Meu Negócio',
    title: 'Ajustar categorias, descrição 750 chars, link com UTM e enviar QR Code de avaliações 5★',
  },
  {
    id: 'sop_routine',
    phase: '6. Rotina Semanal (10 min)',
    title: 'Revisar Termos Pesquisados toda sexta-feira e negativar cliques curiosos + validar site online',
  },
]

const SOP_STORAGE_KEY = 'agency_os_solo_sop_done_v1'
const MRR_GOAL_KEY = 'agency_os_mrr_goal_v1'

export function SoloHubModule({
  clients,
  prospects,
  onNavigateModule,
}: SoloHubModuleProps) {
  const [mrrGoal, setMrrGoal] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(MRR_GOAL_KEY) || 10000)
      return Number.isFinite(saved) && saved > 0 ? saved : 10000
    } catch {
      return 10000
    }
  })

  const [completedSop, setCompletedSop] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SOP_STORAGE_KEY)
      return raw ? (JSON.parse(raw) as string[]) : []
    } catch {
      return []
    }
  })

  const [scenario, setScenario] = useState<ScriptScenarioId>('request_access_hostinger_ads')
  const [targetType, setTargetType] = useState<'client' | 'prospect'>('client')
  const [selectedTargetId, setSelectedTargetId] = useState<string>(
    clients[0]?.id ?? prospects[0]?.id ?? '',
  )
  const [todayDay] = useState(() => new Date().getDate())
  const [copiedScript, setCopiedScript] = useState(false)
  const [copiedBillingId, setCopiedBillingId] = useState<string | null>(null)

  const activeClients = useMemo(
    () => clients.filter((c) => c.status === 'ativo'),
    [clients],
  )

  const currentMrr = useMemo(
    () => activeClients.reduce((sum, c) => sum + c.monthly_fee, 0),
    [activeClients],
  )

  const avgTicket = activeClients.length > 0 ? currentMrr / activeClients.length : 1500
  const mrrMissing = Math.max(0, mrrGoal - currentMrr)
  const clientsNeeded = avgTicket > 0 ? Math.ceil(mrrMissing / avgTicket) : 0
  const goalPct = mrrGoal > 0 ? Math.min(100, Math.round((currentMrr / mrrGoal) * 100)) : 0

  const upcomingBillings = useMemo(() => {
    return activeClients
      .map((c) => {
        const diff =
          c.billing_day >= todayDay
            ? c.billing_day - todayDay
            : c.billing_day + 30 - todayDay
        return { client: c, daysUntil: diff }
      })
      .filter((x) => x.daysUntil <= 7)
      .sort((a, b) => a.daysUntil - b.daysUntil)
  }, [activeClients, todayDay])

  const techGaps = useMemo(() => {
    return activeClients.filter(
      (c) => !c.website_url.trim() || (!c.google_ads_id.trim() && !c.ga4_property_id.trim()),
    )
  }, [activeClients])

  const hotProspects = useMemo(
    () => prospects.filter((p) => p.stage === 'reuniao' || p.stage === 'proposta'),
    [prospects],
  )

  const selectedEntity = useMemo(() => {
    if (targetType === 'client') {
      return clients.find((c) => c.id === selectedTargetId) ?? clients[0] ?? null
    }
    return prospects.find((p) => p.id === selectedTargetId) ?? prospects[0] ?? null
  }, [targetType, selectedTargetId, clients, prospects])

  const targetName =
    targetType === 'client'
      ? (selectedEntity as Client | null)?.name || 'Cliente'
      : (selectedEntity as Prospect | null)?.company_name || 'Empresa'
  const targetNiche = selectedEntity?.niche || 'seu segmento'
  const targetBillingDay =
    targetType === 'client' ? (selectedEntity as Client | null)?.billing_day ?? 10 : 10
  const targetFee =
    targetType === 'client' ? (selectedEntity as Client | null)?.monthly_fee ?? 0 : 0

  const generatedMessage = useMemo(() => {
    if (scenario === 'onboarding_welcome') {
      return (
        `Olá, equipe da *${targetName}*! Sejam muito bem-vindos 🚀\n\n` +
        `Para iniciarmos o projeto de ${targetNiche} ainda hoje, me envie por favor aqui pelo WhatsApp:\n` +
        `1️⃣ Logo em boa qualidade (ou PDF)\n` +
        `2️⃣ 5 a 10 fotos reais da empresa/atendimento\n` +
        `3️⃣ Principais serviços que vocês querem destacar primeiro\n\n` +
        `Assim que recebermos já começamos a estrutura da Landing Page!`
      )
    }
    if (scenario === 'request_access_hostinger_ads') {
      return (
        `Olá! Para publicarmos o site oficial da *${targetName}* com segurança e começarmos a medir cada contato no WhatsApp, precisaremos de 3 passos simples:\n\n` +
        `1️⃣ *Domínio & Hospedagem (Hostinger):* Me passe o acesso ou crie a conta na Hostinger no CPF/CNPJ da empresa para registrarmos o domínio e configurarmos o SSL.\n` +
        `2️⃣ *Google Ads:* Me informe o número ID da conta (ex: 123-456-7890) para vincularmos na nossa MCC.\n` +
        `3️⃣ *Google Analytics 4 & Meu Negócio:* Convidar nosso e-mail como administrador.\n\n` +
        `Se preferir, fazemos uma chamada rápida de 5 minutos compartilhando tela que deixo tudo pronto com você!`
      )
    }
    if (scenario === 'billing_reminder') {
      return (
        `Olá! Passando para lembrar com carinho da mensalidade da *${targetName}* referente ao ciclo do dia *${targetBillingDay}*${targetFee > 0 ? ` no valor de *${formatBRL(targetFee)}*` : ''}.\n\n` +
        `Segue a chave Pix para facilitar:\n` +
        `📌 *Chave Pix:* [SUA CHAVE PIX AQUI]\n\n` +
        `Assim que fizer, pode me mandar o comprovante por aqui mesmo. Muito obrigado pela parceria!`
      )
    }
    if (scenario === 'report_delivery') {
      return (
        `Olá! Acabei de fechar o *Relatório Explicativo de Resultados* da *${targetName}* 📊\n\n` +
        `Nele detalhei em linguagem bem direta quantas pessoas pesquisaram pelos serviços, os cliques no site, quem clicou no WhatsApp e o plano de melhorias para o próximo ciclo.\n\n` +
        `Estou enviando o PDF logo abaixo — qualquer dúvida me chame por aqui!`
      )
    }
    if (scenario === 'proposal_followup') {
      return (
        `Oi! Tudo bem? Passando só para saber se conseguiram olhar a *Proposta & Apresentação de Projeto* que montei para a *${targetName}*.\n\n` +
        `Se tiverem qualquer dúvida sobre as etapas da entrega (Landing Page, domínio na Hostinger ou Google Ads) posso explicar rapidinho em áudio ou call de 10 minutos.`
      )
    }
    // cold_prospect_audit
    return (
      `Olá! Tudo bem? Estava analisando empresas de ${targetNiche} na região e notei que a *${targetName}* tem um excelente potencial para aparecer melhor no Google e converter mais atendimentos no WhatsApp.\n\n` +
      `Preparei uma rápida auditoria gratuita com 3 pontos simples de melhoria que já dobram os contatos semanais. Posso te enviar um resumo por aqui sem compromisso?`
    )
  }, [scenario, targetName, targetNiche, targetBillingDay, targetFee])

  const handleToggleSop = (id: string) => {
    const next = completedSop.includes(id)
      ? completedSop.filter((x) => x !== id)
      : [...completedSop, id]
    setCompletedSop(next)
    localStorage.setItem(SOP_STORAGE_KEY, JSON.stringify(next))
  }

  const handleUpdateMrrGoal = (val: number) => {
    const clean = Math.max(0, val)
    setMrrGoal(clean)
    localStorage.setItem(MRR_GOAL_KEY, String(clean))
  }

  const handleCopyScript = async () => {
    await navigator.clipboard.writeText(generatedMessage)
    setCopiedScript(true)
    setTimeout(() => setCopiedScript(false), 1800)
  }

  const handleCopyBillingMsg = async (client: Client) => {
    const msg =
      `Olá! Passando para lembrar da mensalidade da *${client.name}* (vencimento dia ${client.billing_day}) no valor de *${formatBRL(client.monthly_fee)}*.\n\nQualquer dúvida estou à disposição!`
    await navigator.clipboard.writeText(msg)
    setCopiedBillingId(client.id)
    setTimeout(() => setCopiedBillingId(null), 1800)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Central Solo (Operação Completa de 1 Pessoa)
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Seu painel matinal: meta de MRR, cobranças da semana, pendências técnicas, playbooks WhatsApp e checklist de entrega rápida.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateModule('propostas_precos')}
            className="rounded-lg border border-zinc-800 bg-[#111114] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-900"
          >
            Nova Proposta
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule('estudio_criativo')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Instagram da Agência
          </button>
        </div>
      </div>

      {/* Meta MRR Tracker */}
      <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-emerald-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Meta Mensal Recorrente (MRR Solo)
            </h2>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-zinc-400">Definir Meta (R$):</span>
            <input
              type="number"
              min={1000}
              step={500}
              value={mrrGoal}
              onChange={(e) => handleUpdateMrrGoal(Number(e.target.value))}
              className="w-28 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-xs text-zinc-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
            <span className="text-[11px] text-zinc-400">MRR Atual Ativo</span>
            <p className="mt-1 font-mono text-lg font-semibold text-emerald-400">
              {formatBRL(currentMrr)}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
            <span className="text-[11px] text-zinc-400">Progresso da Meta</span>
            <p className="mt-1 font-mono text-lg font-semibold text-blue-400">{goalPct}%</p>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
            <span className="text-[11px] text-zinc-400">Ticket Médio Atual</span>
            <p className="mt-1 font-mono text-lg font-semibold text-zinc-100">
              {formatBRL(avgTicket)}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
            <span className="text-[11px] text-zinc-400">Faltam p/ Meta</span>
            <p className="mt-1 font-mono text-lg font-semibold text-amber-300">
              {mrrMissing === 0 ? 'Meta Batida!' : `~${clientsNeeded} cliente(s)`}
            </p>
          </div>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-900">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-all"
            style={{ width: `${goalPct}%` }}
          />
        </div>
      </div>

      {/* 3-Column Daily Solo Radar */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Cobranças Próximas */}
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
              <CalendarClock className="h-3.5 w-3.5" />
              Cobranças (Próx. 7 Dias)
            </span>
            <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
              {upcomingBillings.length}
            </span>
          </div>

          {upcomingBillings.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Nenhuma mensalidade programada para os próximos 7 dias.
            </p>
          ) : (
            <div className="space-y-2">
              {upcomingBillings.map(({ client, daysUntil }) => (
                <div
                  key={client.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-zinc-100">{client.name}</p>
                    <p className="font-mono text-[10px] text-zinc-400">
                      {daysUntil === 0 ? 'Vence HOJE' : `Em ${daysUntil} dia(s)`} · Dia {client.billing_day} · {formatBRL(client.monthly_fee)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyBillingMsg(client)}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[10px] font-medium text-emerald-300 hover:bg-emerald-500/20"
                  >
                    {copiedBillingId === client.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedBillingId === client.id ? 'Copiado' : 'Cobrar'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pendências Técnicas nos Clientes */}
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
              <AlertCircle className="h-3.5 w-3.5" />
              Pendências de Configuração
            </span>
            <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
              {techGaps.length}
            </span>
          </div>

          {techGaps.length === 0 ? (
            <p className="text-xs text-emerald-400">
              Todos os clientes ativos possuem site e IDs de medição preenchidos!
            </p>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {techGaps.map((client) => (
                <div
                  key={client.id}
                  className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5 text-xs space-y-1"
                >
                  <p className="font-medium text-zinc-100">{client.name}</p>
                  <p className="text-[11px] text-amber-200/90">
                    {!client.website_url.trim() && '• Falta URL do Site '}
                    {!client.google_ads_id.trim() && !client.ga4_property_id.trim() && '• Falta Google Ads / GA4 ID'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Follow-up Comercial */}
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-300">
              <Rocket className="h-3.5 w-3.5" />
              Leads Quentes (Reunião/Proposta)
            </span>
            <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
              {hotProspects.length}
            </span>
          </div>

          {hotProspects.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Nenhum lead em Reunião/Proposta. Use o Radar de Webscraping para puxar mais empresas!
            </p>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {hotProspects.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-zinc-100">{p.company_name}</p>
                    <p className="text-[10px] text-blue-300">Etapa: {p.stage} · {p.city}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateModule('prospeccao')}
                    className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-[10px] text-zinc-200 hover:bg-zinc-700"
                  >
                    Abrir
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom 2-Columns: WhatsApp Scripts + Standard Solo Delivery Checklist */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* WhatsApp Playbooks */}
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
              <MessageCircle className="h-4 w-4 text-emerald-400" />
              Scripts WhatsApp Prontos (Personalizados em 1 Clique)
            </span>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setTargetType('client')
                    setSelectedTargetId(clients[0]?.id ?? '')
                  }}
                  className={`rounded px-2 py-1 ${targetType === 'client' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400'}`}
                >
                  Cliente
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTargetType('prospect')
                    setSelectedTargetId(prospects[0]?.id ?? '')
                  }}
                  className={`rounded px-2 py-1 ${targetType === 'prospect' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400'}`}
                >
                  Lead Kanban
                </button>
              </div>

              <select
                value={selectedEntity?.id ?? ''}
                onChange={(e) => setSelectedTargetId(e.target.value)}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-100"
              >
                {targetType === 'client'
                  ? clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))
                  : prospects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.company_name}
                      </option>
                    ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {SCRIPT_SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setScenario(sc.id)}
                className={`rounded-lg border p-2 text-left transition-colors ${
                  scenario === sc.id
                    ? 'border-emerald-500/50 bg-emerald-500/10'
                    : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
                }`}
              >
                <span className="block text-[9px] uppercase text-zinc-500">{sc.category}</span>
                <span className="text-[11px] font-medium text-zinc-100">{sc.label}</span>
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <div className="rounded-lg border border-zinc-800 bg-[#09090b] p-4 text-xs leading-relaxed text-zinc-200 whitespace-pre-line">
              {generatedMessage}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleCopyScript}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-500"
              >
                {copiedScript ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedScript ? 'Script Copiado!' : 'Copiar Mensagem WhatsApp'}
              </button>
            </div>
          </div>
        </div>

        {/* Checklist Mestre de Entrega Solo (Hostinger -> Pixel -> Ads 10/10) */}
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
              <CheckSquare className="h-4 w-4 text-blue-400" />
              Checklist Mestre de Entrega (Novo Cliente)
            </span>
            <span className="font-mono text-xs text-blue-400">
              {completedSop.length}/{SOLO_SOP_STEPS.length}
            </span>
          </div>

          <div className="space-y-2">
            {SOLO_SOP_STEPS.map((step) => {
              const done = completedSop.includes(step.id)
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => handleToggleSop(step.id)}
                  className={`flex w-full items-start gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                    done
                      ? 'border-emerald-500/30 bg-emerald-500/5 opacity-75'
                      : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      done
                        ? 'border-emerald-500 bg-emerald-500 text-zinc-950'
                        : 'border-zinc-700'
                    }`}
                  >
                    {done && <Check className="h-3 w-3" />}
                  </span>
                  <div>
                    <span className="block font-mono text-[10px] text-blue-400">{step.phase}</span>
                    <span
                      className={`text-xs ${done ? 'line-through text-zinc-500' : 'text-zinc-200'}`}
                    >
                      {step.title}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
