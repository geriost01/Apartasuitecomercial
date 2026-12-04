import { useState } from 'react'
import { Copy, Download, ExternalLink, FileText, Plus, Printer, X } from 'lucide-react'
import { billTotals, conceptFitsPage, IVA_RATE, summaryFitsPage, validBill } from './guest-bill.js'

const COP = n => new Intl.NumberFormat('es-CO', { style:'currency', currency:'COP', maximumFractionDigits:0 }).format(n)
const date = value => value ? new Intl.DateTimeFormat('es-CO', { day:'numeric', month:'long', year:'numeric' }).format(new Date(`${value}T12:00:00`)) : '—'
const makeItem = (description = '', price = 0) => ({ id:crypto.randomUUID(), included:true, description, quantity:1, price, iva:false, rate:IVA_RATE })
const stayItem = booking => makeItem(`Hospedaje suite ${booking.unit} · ${booking.arrival} al ${booking.departure}`, Number(booking.amount || 0))
const loadImage = src => new Promise(resolve => { const img = new Image(); img.onload=()=>{try{const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;canvas.getContext('2d').drawImage(img,0,0);resolve(canvas.toDataURL('image/png'))}catch{resolve(null)}};img.onerror=()=>resolve(null);img.src=src })
const addWatermark = (doc,logo) => {
  if (!logo || typeof doc.saveGraphicsState !== 'function' || typeof doc.restoreGraphicsState !== 'function' || typeof doc.setGState !== 'function' || typeof doc.GState !== 'function') return
  let saved = false
  try {
    doc.saveGraphicsState()
    saved = true
    doc.setGState(new doc.GState({opacity:0.065}))
    doc.addImage(logo,'PNG',42,105,126,84)
  } catch { /* keep PDF generation working if this jsPDF renderer lacks transparency support */ }
  finally { if (saved) { try { doc.restoreGraphicsState() } catch { /* ignore renderer cleanup errors */ } } }
}
const demoIssuer = {issuer_name:'Aparta Suite La Flora',issuer_city:'Santiago de Cali',issuer_address:'Calle 49 Norte # 5N-68 · dirección de referencia',signer:'Andrea Mayorga',title:'Firma ilustrativa · presentación'}
const paidFor = (booking, ledger) => ledger.filter(row => row.booking_id === booking.id && ['receipt','refund'].includes(row.kind)).reduce((sum,row) => sum + (row.kind === 'receipt' ? 1 : -1) * Number(row.amount || 0) * (row.reversal_of ? -1 : 1), 0)

export default function GuestBill({ bookings, ledger, charges, apartments, signing, initialBooking, onClose }) {
  const getUnit = id => apartments.find(unit => unit.id === id)?.label || '—'
  const itemsFor = booking => booking ? [stayItem({...booking,unit:getUnit(booking.apartment_id)}),...charges.filter(row=>row.booking_id===booking.id&&!row.voided_at).map(row=>({...makeItem(row.description,row.unit_price),quantity:row.quantity,saved:true}))] : [makeItem()]
  const [bookingId,setBookingId] = useState(initialBooking?.id || '')
  const [name,setName] = useState(initialBooking?.guest_name || '')
  const [documentId,setDocumentId] = useState('')
  const [items,setItems] = useState(()=>itemsFor(initialBooking))
  const [error,setError] = useState('')
  const [success,setSuccess] = useState('')
  const [generating,setGenerating] = useState(false)
  const [copied,setCopied] = useState(false)
  const [previewDemo,setPreviewDemo] = useState(!signing?.signature || !signing?.issuer_address)
  const booking = bookings.find(row => row.id === bookingId)
  const paid = booking ? Math.max(0,paidFor(booking,ledger)) : 0
  const totals = billTotals(items,paid)
  const demo = Boolean(booking?.is_demo || previewDemo)
  const chooseBooking = id => {
    const next = bookings.find(row => row.id === id)
    setBookingId(id)
    setName(next?.guest_name || '')
    setItems(itemsFor(next))
    setError('')
    setSuccess('')
    setCopied(false)
  }
  const update = (id, key, value) => setItems(list => list.map(item => item.id === id ? {...item,[key]:value} : item))
  const add = kind => setItems(list => {
    const description = kind === 'snack' ? 'Consumo de minibar / confitería' : kind === 'cleaning' ? 'Aseo adicional' : ''
    const blank = list.findIndex(item => item.included && !item.description.trim() && Number(item.price) === 0)
    if (blank < 0) return [...list,makeItem(description)]
    return list.map((item,index) => index === blank ? {...item,description} : item)
  })
  const copyForDian = async () => {
    if (booking && !booking.is_demo && booking.status !== 'checked_out') { setError('Finaliza la estancia antes de preparar los datos de la cuenta de salida.'); return }
    if (demo) { setError('Los datos de presentación no se copian para emitir una factura real en la DIAN. Desactiva la vista de muestra y configura los datos oficiales.'); return }
    if (!name.trim() || !validBill(items,paid)) { setError('Completa el cliente y al menos un concepto con valor antes de copiar.'); return }
    setError('')
    const selected = items.filter(item=>item.included)
    const lines = selected.map(item=>{
      const base = Number(item.quantity)*Number(item.price), tax = item.iva ? Math.round(base*IVA_RATE/100) : 0
      return `${item.description.trim()} | Cantidad: ${item.quantity} | Unitario: ${COP(Number(item.price))} | IVA: ${item.iva ? `${IVA_RATE}% (${COP(tax)})` : 'No marcado'} | Total: ${COP(base+tax)}`
    })
    const text = [`DATOS PARA DIGITAR EN FACTURACIÓN GRATUITA DIAN · No es factura`, `Cliente: ${name.trim()}`, documentId.trim()&&`Documento: ${documentId.trim()}`, booking&&`Suite ${getUnit(booking.apartment_id)} · ${date(booking.arrival)} al ${date(booking.departure)}`, ...lines, `Subtotal: ${COP(totals.subtotal)}`, `IVA seleccionado: ${COP(totals.iva)}`, `Total: ${COP(totals.total)}`, booking&&`Pagos registrados: ${COP(totals.paid)} · Saldo: ${COP(totals.balance)}`].filter(Boolean).join('\n')
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(()=>setCopied(false),3000) }
    catch { setError('No se pudo copiar. Puedes descargar el PDF con el detalle para transcribirlo en la DIAN.') }
  }
  const generate = async mode => {
    if (booking && !booking.is_demo && booking.status !== 'checked_out') { setError('Finaliza la estancia antes de generar la cuenta de salida.'); return }
    if (!name.trim() || !validBill(items,paid)) { setError('Escribe el cliente y revisa conceptos, cantidades, valores e IVA. Selecciona al menos un concepto con valor.'); return }
    if (!demo && (!signing?.issuer_address?.trim() || !signing?.issuer_name?.trim() || !signing?.signature)) { setError('Configura nombre, dirección y firma autorizada en Configuración → Datos oficiales antes de imprimir una cuenta real.'); return }
    setError(''); setSuccess(''); setGenerating(true)
    // Open while the click still has user activation; browsers block delayed popups.
    const printWindow = mode === 'print' ? window.open('', '_blank') : null
    try {
    const {default:jsPDF} = await import('jspdf')
    const doc = new jsPDF(), selected = items.filter(item => item.included && item.description.trim()), [logo,seal,signaturePreview] = await Promise.all([loadImage('/aparta-suite-logo.webp'),loadImage('/sello-la-flora.png'),loadImage(demo?'/firma-andrea-mayorga-presentacion.png':signing.signature)]), issuer = demo ? demoIssuer : signing
    if(!signaturePreview){printWindow?.close();setError('No se pudo cargar la firma. Revisa la imagen guardada en Configuración e intenta de nuevo.');return}
    doc.setFillColor(39,68,60); doc.rect(0,0,210,43,'F')
    if(logo) try { doc.addImage(logo,'PNG',16,12,28,18.7) } catch { /* keep text header */ }
    doc.setTextColor(255,255,255); doc.setFontSize(16); doc.setFont('helvetica','bold'); doc.text(String(issuer.issuer_name).slice(0,60),logo?50:16,17,{maxWidth:145})
    doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.text(`${issuer.issuer_document ? `NIT / documento ${issuer.issuer_document} · ` : ''}${issuer.issuer_city||'Cali'}`,logo?50:16,25,{maxWidth:145})
    doc.text(String(issuer.issuer_address).slice(0,150),logo?50:16,33,{maxWidth:145})
    doc.setTextColor(39,47,43); doc.setFont('helvetica','bold'); doc.setFontSize(15); doc.text(demo?'CUENTA DE MUESTRA':'CUENTA DETALLADA DE HOSPEDAJE',16,55)
    doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(88,96,89)
    doc.text(`Emitida: ${new Intl.DateTimeFormat('es-CO',{dateStyle:'long',timeZone:'America/Bogota'}).format(new Date())}`,16,65)
    doc.text(`Cliente: ${name.trim().slice(0,100)}`,16,74,{maxWidth:175})
    if (documentId.trim()) doc.text(`Documento: ${documentId.trim().slice(0,35)}`,16,81)
    let y = documentId.trim() ? 93 : 86
    if (booking) { doc.text(`Suite ${getUnit(booking.apartment_id)} · ${date(booking.arrival)} al ${date(booking.departure)}`,16,y,{maxWidth:178}); y += 12 }
    doc.setFont('helvetica','bold'); doc.text('CONCEPTO',16,y); doc.text('CANT.',123,y,{align:'right'}); doc.text('UNITARIO',157,y,{align:'right'}); doc.text('TOTAL',194,y,{align:'right'}); doc.setFont('helvetica','normal'); y += 5
    doc.setDrawColor(220,225,219); doc.line(16,y,194,y); y += 9
    addWatermark(doc,logo)
    for (const item of selected) {
      const amount = Number(item.quantity)*Number(item.price), tax = item.iva ? Math.round(amount*IVA_RATE/100) : 0
      const lines = doc.splitTextToSize(item.description.trim(),93)
      if (!conceptFitsPage(y,lines.length,item.iva)) { doc.addPage(); addWatermark(doc,logo); y = 22 }
      doc.text(lines,16,y); doc.text(String(item.quantity),123,y,{align:'right'}); doc.text(COP(Number(item.price)),157,y,{align:'right'}); doc.text(COP(amount),194,y,{align:'right'})
      y += Math.max(7,lines.length*5)
      if (item.iva) { doc.setTextColor(100,106,98); doc.setFontSize(8); doc.text(`IVA ${IVA_RATE}%: ${COP(tax)}`,16,y); doc.setFontSize(9); doc.setTextColor(39,47,43); y += 7 }
      y += 5
    }
    if (!summaryFitsPage(y,booking?5:4)) { doc.addPage(); addWatermark(doc,logo); y = 22 }
    doc.line(16,y,194,y); y += 10
    for (const [label,value] of [['Subtotal',totals.subtotal],['IVA seleccionado',totals.iva],['Total',totals.total],['Pagos registrados de la reserva',totals.paid],['Saldo de esta cuenta',totals.balance]]) {
      if (!booking && label === 'Pagos registrados de la reserva') continue
      doc.setFont('helvetica',label === 'Total' || label === 'Saldo de esta cuenta' ? 'bold':'normal')
      doc.text(label,16,y); doc.text(COP(value),194,y,{align:'right'}); y += 9
    }
    if (y > 220) { doc.addPage(); addWatermark(doc,logo); y = 22 }
    doc.setDrawColor(210,219,211); doc.line(16,y+3,194,y+3); y+=10
    doc.addImage(signaturePreview,'PNG',18,y,70,16)
    if (seal) doc.addImage(seal,'PNG',143,y-2,49,24)
    doc.setTextColor(68,78,70); doc.setFontSize(9); doc.text(String(issuer.signer||'Administración').slice(0,90),16,y+25)
    doc.setFontSize(8); doc.text(String(issuer.title||'Administración').slice(0,90),16,y+30)
    const fileName = `cuenta-huesped-${(booking ? getUnit(booking.apartment_id) : name.trim()).replace(/[^\w-]/g,'-')}.pdf`
    if (mode === 'download') { doc.save(fileName); setSuccess('PDF descargado. Revisa la carpeta Descargas.') }
    else {
      doc.autoPrint()
      const url = URL.createObjectURL(doc.output('blob'))
      if (printWindow) { printWindow.location.href = url; setSuccess('PDF abierto para imprimir.') }
      else { doc.save(fileName); setSuccess('El navegador bloqueó la impresión; descargamos el PDF para que puedas imprimirlo.') }
      setTimeout(() => URL.revokeObjectURL(url), 120000)
    }
    } catch (err) {
      printWindow?.close()
      console.error('No se pudo generar la cuenta PDF:',err)
      const reason = err instanceof Error ? err.message : String(err || 'Error inesperado')
      setError(`No se pudo generar el PDF: ${reason.slice(0,140)}`)
    } finally { setGenerating(false) }
  }
  return <div className="modal-scrim" onMouseDown={onClose}><section className="modal-card guest-bill-modal" onMouseDown={event=>event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Cuenta para el huésped">
    <div className="modal-head"><div><h2>Cuenta para el huésped</h2><p>Escoge solo lo que vas a cobrar. Abre el PDF para imprimirlo.</p></div><button className="icon-btn" aria-label="Cerrar" onClick={onClose}><X size={18}/></button></div>
    <p className="settings-hint">Cuenta comercial para entregar al huésped. No reemplaza una factura electrónica validada por la DIAN.</p>
    <div className="guest-bill-fields"><label className="field-label">Reserva finalizada (opcional)<select value={bookingId} onChange={event=>chooseBooking(event.target.value)}><option value="">Cuenta sin reserva</option>{bookings.filter(row=>row.status==='checked_out').map(row=><option key={row.id} value={row.id}>Suite {getUnit(row.apartment_id)} · {row.guest_name} · {row.arrival}</option>)}</select></label><label className="field-label">Cliente<input value={name} onChange={event=>setName(event.target.value)} maxLength="100" placeholder="Nombre o razón social" required/></label><label className="field-label">Documento del cliente (opcional)<input value={documentId} onChange={event=>setDocumentId(event.target.value)} maxLength="35" placeholder="Cédula o NIT"/></label></div>
    <div className="guest-bill-items"><h3>Conceptos a incluir</h3>{items.map(item=><div className="guest-bill-item" key={item.id}><label className="guest-bill-check"><input type="checkbox" checked={item.included} onChange={event=>update(item.id,'included',event.target.checked)}/> Incluir</label><label className="field-label guest-bill-description">Concepto<input value={item.description} maxLength="160" disabled={item.saved} onChange={event=>update(item.id,'description',event.target.value)} placeholder="Hospedaje, gaseosa, aseo extra..."/></label><label className="field-label">Cantidad<input type="number" min="1" max="1000" step="1" disabled={item.saved} value={item.quantity} onChange={event=>update(item.id,'quantity',event.target.value)}/></label><label className="field-label">Valor unitario antes de IVA<input type="number" min="0" step="1" disabled={item.saved} value={item.price} onChange={event=>update(item.id,'price',event.target.value)}/></label><label className="guest-bill-check"><input type="checkbox" checked={item.iva} onChange={event=>update(item.id,'iva',event.target.checked)}/> Cobrar IVA</label>{item.iva&&<span className="guest-bill-fixed-tax">IVA fijo {IVA_RATE}%</span>}<b>{COP(Number(item.quantity||0)*Number(item.price||0) + (item.iva ? Math.round(Number(item.quantity||0)*Number(item.price||0)*IVA_RATE/100) : 0))}</b>{!item.saved&&<button type="button" className="icon-btn" aria-label={`Quitar ${item.description||'concepto'}`} onClick={()=>setItems(list=>list.filter(row=>row.id!==item.id))}><X size={15}/></button>}</div>)}</div>
    <div className="guest-bill-add"><button className="secondary-btn" onClick={()=>add('snack')}><Plus size={15}/> Confitería</button><button className="secondary-btn" onClick={()=>add('cleaning')}><Plus size={15}/> Aseo extra</button><button className="secondary-btn" onClick={()=>add('other')}><Plus size={15}/> Otro concepto</button></div>
    <details><summary>¿El cliente necesita factura electrónica?</summary><p className="settings-hint">Copia los datos y emite la factura en el servicio gratuito de la DIAN. Esta cuenta no se sincroniza automáticamente.</p><div className="guest-bill-free-tools"><button type="button" className="secondary-btn" onClick={copyForDian}><Copy size={15}/>{copied?'Datos copiados':'Copiar datos para DIAN'}</button><a className="secondary-btn" href="https://micrositios.dian.gov.co/sistema-de-facturacion-electronica/facturacion-gratuita-dian/" target="_blank" rel="noreferrer"><ExternalLink size={15}/> Guía gratuita DIAN</a></div></details>
    <div className="guest-bill-summary"><span>Subtotal <b>{COP(totals.subtotal)}</b></span><span>IVA (19% si se marca) <b>{COP(totals.iva)}</b></span><span>Total <b>{COP(totals.total)}</b></span>{booking&&<><span>Pagos registrados <b>{COP(totals.paid)}</b></span><span>Saldo de esta cuenta <b>{COP(totals.balance)}</b></span></>}</div>
    {booking&&<p className="settings-hint">Los consumos guardados durante la estancia aparecen aquí. El IVA y los conceptos añadidos solo para este PDF no modifican la reserva ni registran dinero recibido; anota el pago por separado.</p>}
    <label className="guest-bill-check"><input type="checkbox" checked={demo} disabled={Boolean(booking?.is_demo)} onChange={event=>setPreviewDemo(event.target.checked)}/> Vista de presentación con datos y firma de prueba</label>
    {demo&&<p className="guest-bill-notice">Documento de muestra: firma ilustrativa «Andrea Mayorga» y dirección de referencia. El sello de la marca permanece igual; la cuenta está marcada como muestra y no tiene validez fiscal. Para una cuenta real, configura tus datos en Configuración.</p>}{error&&<p className="form-error" role="alert">{error}</p>}{success&&<p className="login-notice" role="status">{success}</p>}
    <div className="modal-actions"><button className="secondary-btn" onClick={onClose}>Cancelar</button><button className="secondary-btn" disabled={generating} onClick={()=>generate('download')}><Download size={16}/> {generating?'Generando…':'Descargar PDF'}</button><button className="primary-btn" disabled={generating} onClick={()=>generate('print')}><Printer size={16}/> {generating?'Generando…':'Abrir para imprimir'}</button></div>
  </section></div>
}
