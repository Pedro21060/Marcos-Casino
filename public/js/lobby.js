const $ = (s) => document.querySelector(s)
const saved = (code) => localStorage.getItem('imperial.key.' + code) || undefined
const linkCode = () =>
  location.hash
    .slice(1)
    .toUpperCase()
    .match(/^[A-HJ-NP-Z2-9]{8}$/)?.[0]
export const invitation = (code) => location.origin + location.pathname + '#' + code
export class Lobby {
  constructor(send) {
    this.send = send
    const form = $('#auth'),
      code = $('#code'),
      name = form.elements.name
    const last = localStorage.getItem('imperial.last')
    name.value = localStorage.getItem('imperial.nickname') || ''
    code.value = linkCode() || ''
    this.active = sessionStorage.getItem('imperial.active')
    if (code.value && code.value !== this.active) this.active = null
    if (last && saved(last)) {
      $('#back').hidden = false
      $('#back').textContent = 'Volver a mi sala · ' + last
      $('#back').onclick = () => {
        this.error('')
        this.pending = last
        this.send('resume', { code: last, token: saved(last) })
      }
    }
    code.oninput = () => (code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
    $('#tab-create').onclick = () => this.mode(true)
    $('#tab-join').onclick = () => this.mode(false)
    form.onchange = () => this.privacy()
    this.mode(false)
    form.onsubmit = (e) => {
      e.preventDefault()
      this.error('')
      if (this.creating)
        this.send('create', {
          name: name.value.trim(),
          title: form.elements.title.value.trim(),
          visible: form.elements.visibility.value === 'public',
        })
      else this.send('join', { name: name.value.trim(), code: code.value, token: saved(code.value) })
    }
    const msg = sessionStorage.getItem('imperial.message')
    if (msg) {
      this.error(msg)
      sessionStorage.removeItem('imperial.message')
    }
    addEventListener('hashchange', () => {
      if (linkCode() && !$('#login').hidden) {
        this.mode(false)
        code.value = linkCode()
      }
    })
  }
  error(text) {
    $('#entry-error').textContent = text
    $('#entry-error').hidden = !text
  }
  privacy() {
    const visible = $('#auth').elements.visibility.value === 'public'
    $('#privacy').textContent = visible
      ? 'Aparecerá en la lista pública. Serás el administrador.'
      : 'Solo se entra con tu código o enlace. Serás el administrador.'
  }
  mode(create) {
    this.creating = create
    this.error('')
    $('#code-label').hidden = $('#code').disabled = create
    $('#directory').hidden = create
    $('#new-room').hidden = $('#auth').elements.title.disabled = !create
    $('#auth').elements.title.required = create
    $('#tab-join').classList.toggle('selected', !create)
    $('#tab-create').classList.toggle('selected', create)
    $('#submit').textContent = create ? 'Crear y entrar →' : 'Entrar en la sala →'
    this.privacy()
  }
  connect() {
    if (this.active && saved(this.active))
      this.send('resume', { code: this.active, token: saved(this.active) })
    else $('#submit').disabled = false
  }
  list(rooms) {
    $('#room-count').textContent = rooms.length
    const box = $('#rooms')
    box.replaceChildren()
    if (!rooms.length) box.textContent = 'Todavía no hay salas públicas. Crea la primera.'
    for (const r of rooms) {
      const b = document.createElement('button')
      b.className = 'room-card'
      const title = document.createElement('strong'),
        meta = document.createElement('small'),
        action = document.createElement('span')
      title.textContent = r.title
      meta.textContent = r.online + ' / ' + r.capacity + ' en línea'
      action.textContent = saved(r.code) ? 'Volver →' : r.full ? 'Completa' : 'Entrar →'
      b.disabled = r.full && !saved(r.code)
      b.append(title, meta, action)
      b.onclick = () => {
        $('#code').value = r.code
        if (saved(r.code)) {
          this.pending = r.code
          return this.send('resume', { code: r.code, token: saved(r.code) })
        }
        const name = $('#auth').elements.name
        if (!name.value.trim()) {
          name.focus()
          this.error('Escribe tu apodo para entrar en ' + r.title)
          return
        }
        $('#auth').requestSubmit()
      }
      box.append(b)
    }
  }
  session(a) {
    this.active = a.code
    sessionStorage.setItem('imperial.active', a.code)
    localStorage.setItem('imperial.last', a.code)
    localStorage.setItem('imperial.key.' + a.code, a.token)
    localStorage.setItem('imperial.nickname', a.name)
    history.replaceState(null, '', location.pathname)
  }
  reset(text, forget = false) {
    if (forget && this.active) localStorage.removeItem('imperial.key.' + this.active)
    sessionStorage.removeItem('imperial.active')
    if (text) sessionStorage.setItem('imperial.message', text)
    location.replace(location.pathname + location.search)
  }
}
