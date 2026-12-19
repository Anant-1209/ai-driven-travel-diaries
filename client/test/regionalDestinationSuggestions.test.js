import test from 'node:test';
import assert from 'node:assert/strict';
import { getRegionalDestinationSuggestions } from '../src/data/regionalDestinationSuggestions.js';

test('Ahmedabad searches suggest local and wider Gujarat trip ideas', () => {
  const suggestions = getRegionalDestinationSuggestions('Ahmedabad');

  assert.equal(suggestions.state, 'Gujarat');
  assert.ok(suggestions.nearby.includes('Gandhinagar'));
  assert.ok(suggestions.circuit.includes('Somnath'));
  assert.ok(suggestions.circuit.includes('Dwarka'));
});

test('Pune searches suggest nearby and wider Maharashtra destinations', () => {
  const suggestions = getRegionalDestinationSuggestions('Pune');

  assert.equal(suggestions.state, 'Maharashtra');
  assert.ok(suggestions.nearby.includes('Bhimashankar'));
  assert.ok(suggestions.circuit.includes('Ganpatipule'));
});

test('a known city takes precedence over an unrelated state inferred from search matches', () => {
  const suggestions = getRegionalDestinationSuggestions('Ahmedabad', 'Maharashtra');

  assert.equal(suggestions.state, 'Gujarat');
});

test('Mumbai searches provide local and wider Maharashtra trip ideas', () => {
  const suggestions = getRegionalDestinationSuggestions('Mumbai');

  assert.equal(suggestions.state, 'Maharashtra');
  assert.ok(suggestions.nearby.includes('Alibaug'));
  assert.ok(suggestions.circuit.includes('Ganpatipule'));
});

test('Bengaluru and Bangalore aliases resolve to Karnataka suggestions', () => {
  for (const city of ['Bengaluru', 'Bangalore']) {
    const suggestions = getRegionalDestinationSuggestions(city);

    assert.equal(suggestions.state, 'Karnataka');
    assert.ok(suggestions.nearby.includes('Mysuru'));
    assert.ok(suggestions.circuit.includes('Coorg'));
  }
});

test('Nainital searches provide nearby lake destinations and a wider Uttarakhand circuit', () => {
  const suggestions = getRegionalDestinationSuggestions('Nainital');

  assert.equal(suggestions.state, 'Uttarakhand');
  assert.ok(suggestions.nearby.includes('Bhimtal'));
  assert.ok(suggestions.circuit.includes('Kedarnath'));
});

test('Himachal searches provide nearby suggestions and a wider state circuit', () => {
  const city = getRegionalDestinationSuggestions('Shimla');
  const state = getRegionalDestinationSuggestions('Himachal');

  assert.equal(city.state, 'Himachal Pradesh');
  assert.ok(city.nearby.includes('Kufri'));
  assert.ok(state.circuit.includes('Spiti Valley'));
});

test('city aliases resolve before a different state inferred from community results', () => {
  assert.equal(getRegionalDestinationSuggestions('Mumbai', 'Gujarat').state, 'Maharashtra');
});

test('state searches return a broad regional circuit without claiming nearby places', () => {
  const suggestions = getRegionalDestinationSuggestions('', 'Gujarat');

  assert.equal(suggestions.state, 'Gujarat');
  assert.deepEqual(suggestions.nearby, []);
  assert.ok(suggestions.circuit.includes('Rann of Kutch'));
});

test('unknown regions do not receive invented suggestions', () => {
  assert.equal(getRegionalDestinationSuggestions('an unknown destination'), null);
});
