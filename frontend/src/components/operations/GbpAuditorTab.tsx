import {
  Check,
  CheckSquare,
  Copy,
  Download,
  MapPin,
  QrCode,
  Square,
  Star,
} from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import type { Client } from '../../types/agency'

interface GbpAuditorTabProps {
  clients: Client[]
}

const GBP_AUDIT_ITEMS = [
  {
    key: 'gbp_name',
    title: 'Nome comercial limpo (sem spam de palavras-chave para evitar suspensão)',
  },
  {
    key: 'gbp_primary_cat',
    title: 'Categoria principal exata + 2 a 4 categorias secundárias relevantes',
  },
  {
    key: 'gbp_desc',
    title: 'Descrição de 750 caracteres contendo serviços principais + cidade/bairros',
  },
  {
    key: 'gbp_utm',
    title: 'Link do site configurado com UTM (utm_source=google&utm_medium=gbp)',
  },
  {
    key: 'gbp_services',
    title: 'Catálogo de Serviços/Produtos preenchido com descrição e faixa de valor',
  },
  {
    key: 'gbp_photos',
    title: 'Mínimo 10 fotos reais (fachada, interior, equipe e serviço em execução)',
  },
  {
    key: 'gbp_hours',
    title: 'Horário de funcionamento, feriados e WhatsApp principal atualizados',
  },
  {
    key: 'gbp_posts',
    title: 'Rotina de 1 postagem semanal + resposta com palavras-chave às avaliações',
  },
]

export function GbpAuditorTab({ clients }: GbpAuditorTabProps) {
  const [selectedClientId, setSelectedClientId] = useState(clients[0]?.id ?? '')
  const [businessName, setBusinessName] = useState(
    clients[0]?.name || 'Odonto Lumina',
  )
  const [niche, setNiche] = useState(clients[0]?.niche || 'Odontologia Estética')
  const [city, setCity] = useState('Campinas, SP')
  const [websiteUrl, setWebsiteUrl] = useState(
    clients[0]?.website_url || 'https://odontolumina.com.br',
  )
  const [placeIdOrUrl, setPlaceIdOrUrl] = useState('')
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({
    gbp_name: true,
    gbp_primary_cat: true,
  })
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const handleSelectClient = (id: string) => {
    setSelectedClientId(id)
    const found = clients.find((c) => c.id === id)
    if (!found) return
    setBusinessName(found.name)
    setNiche(found.niche || '')
    setWebsiteUrl(found.website_url || '')
  }

  // Link de avaliação 5 estrelas (Place ID direto ou busca oficial do Google)
  const reviewUrl = placeIdOrUrl.trim().startsWith('http')
    ? placeIdOrUrl.trim()
    : placeIdOrUrl.trim()
      ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(
          placeIdOrUrl.trim(),
        )}`
      : `https://www.google.com/search?q=${encodeURIComponent(
          `${businessName} ${city} avaliar no google`,
        )}`

  const utmSiteUrl = websiteUrl.trim()
    ? `${websiteUrl.trim().replace(/\/+$/, '')}/?utm_source=google&utm_medium=gbp&utm_campaign=perfil_empresa`
    : ''

  const seoDescription = `A ${businessName} é referência em ${niche || 'atendimento especializado'} em ${city}, oferecendo atendimento humanizado, estrutura moderna e foco total em resultados reais. Entre em contato pelo WhatsApp para agendar sua avaliação ou solicitar um orçamento rápido em ${city}.`

  useEffect(() => {
    QRCode.toDataURL(reviewUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#09090b', light: '#ffffff' },
    }).then(setQrDataUrl)
  }, [reviewUrl])

  const handleCopy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 1600)
  }

  const handleDownloadQrCard = () => {
    if (!qrDataUrl) return
    const link = document.createElement('a')
    const slug = businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    link.href = qrDataUrl
    link.download = `qrcode-avaliacao-5estrelas-${slug}.png`
    link.click()
  }

  const completedCount = GBP_AUDIT_ITEMS.filter((i) => checkedMap[i.key]).length
  const progressPct = Math.round((completedCount / GBP_AUDIT_ITEMS.length) * 100)

  return (
    <div className="space-y-6">
      {/* Top Config */}
      <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Auditor Google Meu Negócio (GBP) & Gerador de Avaliações 5★
            </h2>
            <p className="text-xs text-zinc-400">
              Checklist técnico de ranqueamento no Google Maps, gerador de descrição SEO + UTM e QR Code pronto para o balcão do cliente.
            </p>
          </div>
          <select
            value={selectedClientId}
            onChange={(e) => handleSelectClient(e.target.value)}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="Nome da Empresa"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
          />
          <input
            type="text"
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            placeholder="Nicho / Especialidade"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
          />
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Cidade"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
          />
          <input
            type="text"
            value={placeIdOrUrl}
            onChange={(e) => setPlaceIdOrUrl(e.target.value)}
            placeholder="Place ID (ChIJ...) ou Link Avaliação"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Checklist + SEO Description + UTM Link */}
        <div className="space-y-5 lg:col-span-7">
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <MapPin className="h-3.5 w-3.5 text-blue-400" />
                Checklist de Otimização Local ({progressPct}%)
              </span>
              <span className="font-mono text-xs text-emerald-400">
                {completedCount}/{GBP_AUDIT_ITEMS.length} itens
              </span>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="space-y-1.5">
              {GBP_AUDIT_ITEMS.map((item) => {
                const checked = Boolean(checkedMap[item.key])
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      setCheckedMap((prev) => ({
                        ...prev,
                        [item.key]: !prev[item.key],
                      }))
                    }
                    className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-zinc-900"
                  >
                    {checked ? (
                      <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <Square className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                    )}
                    <span
                      className={
                        checked ? 'text-zinc-500 line-through' : 'text-zinc-200'
                      }
                    >
                      {item.title}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-300">
                  Descrição Otimizada para SEO Local ({seoDescription.length}/750)
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('desc', seoDescription)}
                  className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
                >
                  {copiedKey === 'desc' ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copiar
                    </>
                  )}
                </button>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-[#09090b] p-3 text-xs leading-relaxed text-zinc-300">
                {seoDescription}
              </div>
            </div>

            {utmSiteUrl && (
              <div className="space-y-2 border-t border-zinc-800/80 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-300">
                    URL do Site com Rastreamento UTM (Colar no Perfil Google)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('utm', utmSiteUrl)}
                    className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
                  >
                    {copiedKey === 'utm' ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copiar UTM
                      </>
                    )}
                  </button>
                </div>
                <div className="truncate rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-2 font-mono text-[11px] text-blue-400">
                  {utmSiteUrl}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Visual Google Maps Preview + Real 5-Star QR Code Card */}
        <div className="space-y-5 lg:col-span-5">
          {/* Live Google Search / Maps Card Preview */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-3">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Prévia no Google Maps / Busca Local
            </span>
            <div className="rounded-lg border border-zinc-800 bg-[#0b0c10] p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-zinc-100">
                    {businessName || 'Sua Empresa'}
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                    <span className="font-mono font-semibold text-amber-400">4.9</span>
                    <span className="text-amber-400">★★★★★</span>
                    <span className="text-zinc-500">(48 avaliações)</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    {niche || 'Serviços'} · {city}
                  </p>
                </div>
                <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
                  Aberto agora
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2">
                <span className="rounded-md border border-zinc-800 bg-zinc-900 py-1.5 text-center text-[11px] text-blue-400">
                  Website (UTM)
                </span>
                <span className="rounded-md border border-zinc-800 bg-zinc-900 py-1.5 text-center text-[11px] text-zinc-300">
                  Rotas Maps
                </span>
                <span className="rounded-md border border-zinc-800 bg-zinc-900 py-1.5 text-center text-[11px] text-zinc-300">
                  Ligar / WhatsApp
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-6 flex flex-col items-center justify-between space-y-4">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                Cartão de Avaliação 5 Estrelas (QR Real)
              </div>
              <p className="text-xs text-zinc-400">
                Baixe o QR Code para o cliente imprimir no balcão ou enviar após o atendimento.
              </p>
            </div>

          <div className="rounded-2xl border border-zinc-700 bg-white p-5 text-center shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-wide text-zinc-900">
              {businessName}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-600">
              Avalie nosso atendimento no Google ★★★★★
            </p>
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="QR Code de Avaliação Google"
                className="mx-auto my-3 h-48 w-48"
              />
            )}
            <p className="text-[10px] font-medium text-zinc-500">
              Aponte a câmera do celular para avaliar em 10 segundos
            </p>
          </div>

          <div className="w-full space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadQrCard}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500"
              >
                <Download className="h-3.5 w-3.5" />
                Baixar QR Code (.PNG)
              </button>
              <button
                type="button"
                onClick={() => handleCopy('review_link', reviewUrl)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
              >
                <QrCode className="h-3.5 w-3.5" />
                {copiedKey === 'review_link' ? 'Copiado!' : 'Copiar Link'}
              </button>
            </div>
            <p className="truncate text-center font-mono text-[10px] text-zinc-500">
              {reviewUrl}
            </p>
          </div>
          </div>
        </div>
      </div>
    </div>
  )
}
