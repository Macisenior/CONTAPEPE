import test from 'node:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'
import { budgetChoices, createBudget, valueLine } from './budgets.js'
import { openLocalStore } from './cloudWorks.js'

const work = {
  id: 'obra', client: 'Cliente ficticio', rooms: [
    { id: 'salon', type: 'Salón', width: '3,5', length: '4', height: '2,5', hours: '2', photos: [] },
  ],
}

test('una fachada guardada se calcula por ancho y alto y admite horas y descuentos', () => {
  const line = {
    type: 'Fachada', mode: 'shared', width: '25', length: '', height: '10',
    wallRate: '10', hours: '5', hourlyRate: '25', addHours: true,
  }
  assert.deepEqual(valueLine(line, '6'), {
    walls: 250, ceiling: null, area: 250, hours: 5, cents: 262500, errors: [],
  })
  assert.equal(valueLine({ ...line, length: '8', wallDeduction: '2,5' }, '6').cents, 260000)
  assert.equal(valueLine({ ...line, mode: 'hours' }, '6').cents, 12500)
})

test('permite elegir techo sin alto o superficie vertical sin largo para otros trabajos', () => {
  const [line] = createBudget(work).lines
  const ceiling = valueLine({ ...line, geometry: 'ceiling', height: '', ceilingDeduction: '2' }, '6')
  assert.deepEqual(ceiling, { walls: null, ceiling: 14, area: 12, hours: 0, cents: 7200, errors: [] })
  const vertical = valueLine({ ...line, geometry: 'vertical', length: '' }, '6')
  assert.deepEqual(vertical, { walls: 8.75, ceiling: null, area: 8.75, hours: 0, cents: 5250, errors: [] })
})

test('identifica duplicados antiguos y conserva sus registros al activar uno', () => {
  const first = { ...createBudget(work), id: 'first' }
  const second = { ...first, id: 'second', rate: '12' }
  assert.deepEqual(budgetChoices([first, second], work.id).choices, [first, second])
  const active = { ...second, id: createBudget(work).id }
  assert.deepEqual(budgetChoices([first, second, active], work.id), {
    choices: [active], archived: [first, second],
  })
  assert.equal(createBudget(work).id, active.id)
})

test('valora superficies brutas y solo añade horas expresamente', () => {
  const budget = createBudget(work)
  const [line] = budget.lines
  const gross = valueLine(line, budget.rate)
  assert.deepEqual(gross, { walls: 37.5, ceiling: 14, area: 51.5, hours: 0, cents: 30900, errors: [] })
  const separate = valueLine({
    ...line, mode: 'separate', wallDeduction: '2,5', wallRate: '8',
    ceilingRate: '5', addHours: true, hourlyRate: '20',
  }, budget.rate)
  assert.equal(separate.cents, 39000)
  assert.equal(separate.area, 49)
  assert.equal(separate.hours, 2)
  assert.equal(work.rooms[0].width, '3,5')
  assert.equal(valueLine({ ...line, mode: 'hours', addHours: true, hourlyRate: '20' }, '6').cents, 4000)
  assert.equal(valueLine({ ...line, mode: 'walls', rate: '0' }, '6').cents, 0)
  assert.equal(valueLine({ ...line, mode: 'ceiling', ceilingRate: '7' }, '6').cents, 9800)
})

test('advierte de datos incompletos y nunca aplica superficies negativas', () => {
  const [line] = createBudget(work).lines
  assert.equal(valueLine({ ...line, height: '' }, '6').errors.length, 1)
  const excess = valueLine({ ...line, mode: 'ceiling', ceilingDeduction: '15' }, '6')
  assert.equal(excess.area, 0)
  assert.equal(excess.errors.length, 1)
  assert.equal(valueLine({ ...line, mode: 'hours' }, '6').errors.length, 1)
})

test('recupera el borrador de IndexedDB sin mezclarlo con las obras', async () => {
  const namespace = 'budget-isolation'
  const works = openLocalStore(namespace)
  const budgets = openLocalStore(namespace, 'budgets')
  const draft = createBudget(work)
  await works.commit(() => ({ remote: [work], queue: [] }))
  await budgets.commit(() => ({ remote: [draft], queue: [] }))
  assert.deepEqual((await openLocalStore(namespace, 'budgets').get('budgets')).remote, [draft])
  assert.deepEqual((await works.get('workspace')).remote, [work])
})
