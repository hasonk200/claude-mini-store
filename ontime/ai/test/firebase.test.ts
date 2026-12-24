import test from 'node:test';
import assert from 'node:assert/strict';
import {getFirebaseServices,JOURNAL_DATABASE,ONTIME_PROJECT,ORBIT_PROJECT} from '../src/firebase.js';

test('AI journal uses its own named database, never the default one with Orbit notes',()=>{
  const {orbitDb,ontimeDb}=getFirebaseServices();
  assert.equal(JOURNAL_DATABASE,'ontime-assistant');
  assert.equal(orbitDb.databaseId,JOURNAL_DATABASE);
  assert.equal(ontimeDb.databaseId,'(default)');
  assert.equal(orbitDb.formattedName,`projects/${ORBIT_PROJECT}/databases/${JOURNAL_DATABASE}`);
  assert.notEqual(ORBIT_PROJECT,ONTIME_PROJECT);
  assert.notEqual(orbitDb,ontimeDb);
});
