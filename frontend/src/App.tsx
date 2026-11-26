import { useCallback, useEffect, useState } from 'react'
import { ClientsModule } from './components/clients/ClientsModule'
import { Sidebar } from './components/layout/Sidebar'
import { Toast, type ToastState } from './components/layout/Toast'
import { GoogleAdsModule } from './components/operations/GoogleAdsModule'
import { PricingProposalModule } from './components/operations/PricingProposalModule'
import { CreativeStudioModule } from './components/placeholders/CreativeStudioModule'
import { PerformanceModule } from './components/placeholders/PerformanceModule'
import { ReportsModule } from './components/placeholders/ReportsModule'
import { ProspectsModule } from './components/prospects/ProspectsModule'
import { clientsService } from './services/clientsService'
import { operationsService } from './services/operationsService'
import { prospectsService } from './services/prospectsService'
import type {
  Client,
  ClientInput,
  ModuleId,
  Prospect,
  ProspectInput,
} from './types/agency'

export function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard_clientes')
  const [clients, setClients] = useState<Client[]>([])
  const [prospects, setProspects] = useState<Prospect[]>([])
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState<ToastState | null>(null)

  const showToast = useCallback(
    (
      message: string,
      options?: {
        type?: 'success' | 'error'
        actionLabel?: string
        onAction?: () => void
      },
    ) => {
      const id = crypto.randomUUID()
      setToast({
        id,
        message,
        type: options?.type ?? 'success',
        actionLabel: options?.actionLabel,
        onAction: options?.onAction,
      })
      setTimeout(() => {
        setToast((current) => (current?.id === id ? null : current))
      }, 4500)
    },
    [],
  )

  useEffect(() => {
    let mounted = true
    async function loadData() {
      try {
        const [clientsData, prospectsData] = await Promise.all([
          clientsService.list(),
          prospectsService.list(),
        ])
        if (mounted) {
          setClients(clientsData)
          setProspects(prospectsData)
        }
      } catch (err) {
        if (mounted) {
          showToast(
            err instanceof Error ? err.message : 'Erro ao carregar dados iniciais.',
            { type: 'error' },
          )
        }
      } finally {
        if (mounted) setLoading(false)
      }
    }
    loadData()
    return () => {
      mounted = false
    }
  }, [showToast])

  // Client CRUD handlers
  const handleCreateClient = async (input: ClientInput) => {
    const created = await clientsService.create(input)
    await operationsService.getChecklist(created)
    setClients((prev) => [created, ...prev])
    showToast(`Cliente "${created.name}" adicionado com checklist de onboarding.`)
  }

  const handleUpdateClient = async (id: string, patch: Partial<ClientInput>) => {
    const updated = await clientsService.update(id, patch)
    setClients((prev) => prev.map((c) => (c.id === id ? updated : c)))
    showToast(`Cliente "${updated.name}" atualizado.`)
  }

  const handleDeleteClient = async (id: string) => {
    await clientsService.remove(id)
    setClients((prev) => prev.filter((c) => c.id !== id))
    showToast('Cliente removido.')
  }

  // Prospect CRUD + Drag/Convert handlers
  const handleCreateProspect = async (input: ProspectInput) => {
    const created = await prospectsService.create(input)
    setProspects((prev) => [created, ...prev])
    showToast(`Lead "${created.company_name}" adicionado ao funil.`)
  }

  const handleUpdateProspect = async (id: string, patch: Partial<ProspectInput>) => {
    const previous = prospects
    setProspects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    )
    try {
      const updated = await prospectsService.update(id, patch)
      setProspects((prev) => prev.map((p) => (p.id === id ? updated : p)))
      if (Object.keys(patch).some((k) => k !== 'stage')) {
        showToast('Lead atualizado.')
      }
    } catch (err) {
      setProspects(previous)
      showToast(
        err instanceof Error ? err.message : 'Falha ao atualizar lead.',
        { type: 'error' },
      )
    }
  }

  const handleDeleteProspect = async (id: string) => {
    await prospectsService.remove(id)
    setProspects((prev) => prev.filter((p) => p.id !== id))
    showToast('Lead removido do funil.')
  }

  const handleConvertToClient = async (prospect: Prospect, clientInput: ClientInput) => {
    const { client, prospect: updatedProspect } =
      await prospectsService.convertToClient(prospect, clientInput)
    await operationsService.getChecklist(client)
    setClients((prev) => [client, ...prev])
    setProspects((prev) =>
      prev.map((p) => (p.id === updatedProspect.id ? updatedProspect : p)),
    )
    showToast(`"${client.name}" convertido com checklist de implantação pronto.`, {
      actionLabel: 'Abrir Ficha',
      onAction: () => {
        setActiveModule('dashboard_clientes')
        setSelectedClientId(client.id)
      },
    })
  }

  const handleOpenConvertedClient = (clientId: string) => {
    setActiveModule('dashboard_clientes')
    setSelectedClientId(clientId)
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <Sidebar
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        clientsCount={clients.filter((c) => c.status === 'ativo').length}
        prospectsCount={prospects.filter((p) => p.stage !== 'perdido').length}
      />

      <main className="lg:pl-60">
        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {loading ? (
            <div className="space-y-4">
              <div className="h-7 w-48 animate-pulse rounded bg-zinc-900" />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="h-24 animate-pulse rounded-xl bg-zinc-900/70" />
                <div className="h-24 animate-pulse rounded-xl bg-zinc-900/70" />
                <div className="h-24 animate-pulse rounded-xl bg-zinc-900/70" />
              </div>
              <div className="h-72 animate-pulse rounded-xl bg-zinc-900/60" />
            </div>
          ) : (
            <>
              {activeModule === 'dashboard_clientes' && (
                <ClientsModule
                  clients={clients}
                  selectedClientId={selectedClientId}
                  onSelectClientId={setSelectedClientId}
                  onCreateClient={handleCreateClient}
                  onUpdateClient={handleUpdateClient}
                  onDeleteClient={handleDeleteClient}
                  onNavigateModule={setActiveModule}
                />
              )}

              {activeModule === 'prospeccao' && (
                <ProspectsModule
                  clients={clients}
                  prospects={prospects}
                  onCreateProspect={handleCreateProspect}
                  onUpdateProspect={handleUpdateProspect}
                  onDeleteProspect={handleDeleteProspect}
                  onConvertToClient={handleConvertToClient}
                  onOpenConvertedClient={handleOpenConvertedClient}
                />
              )}

              {activeModule === 'propostas_precos' && (
                <PricingProposalModule prospects={prospects} />
              )}

              {activeModule === 'google_ads' && (
                <GoogleAdsModule clients={clients} />
              )}

              {activeModule === 'performance' && (
                <PerformanceModule clients={clients} />
              )}

              {activeModule === 'relatorios' && (
                <ReportsModule clients={clients} />
              )}

              {activeModule === 'estudio_criativo' && (
                <CreativeStudioModule clients={clients} />
              )}
            </>
          )}
        </div>
      </main>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}

export default App
