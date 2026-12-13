// objectives.js — mission win/lose evaluation and objective banner text.

function living(units, side) {
  return (units || []).filter((u) => u && u.hp > 0 && (!side || u.side === side));
}

/** The lord: bannerlord class or an explicit isLord flag (player side). */
export function findLord(units) {
  return (units || []).find(
    (u) => u && u.side === 'player' && (u.isLord || u.classId === 'bannerlord'),
  ) || null;
}

/**
 * Evaluate the mission state.
 * Returns 'win', 'lose', or null (battle continues).
 * Lose: the lord falls, or every player unit falls, or the turn limit is
 * exceeded (rout/boss/seize/escape only). Win per objective type.
 */
export function checkObjective(mission, units, turn) {
  if (!mission) return null;
  const players = living(units, 'player');
  const enemies = living(units, 'enemy');
  const lord = findLord(units);

  if (players.length === 0) return 'lose';
  if (lord && lord.hp <= 0) return 'lose';

  switch (mission.objective) {
    case 'rout':
      if (enemies.length === 0) return 'win';
      break;
    case 'boss': {
      const bosses = (units || []).filter((u) => u && u.boss && u.side === 'enemy');
      if (bosses.length > 0 && bosses.every((b) => b.hp <= 0)) return 'win';
      break;
    }
    case 'defend':
      if (turn > (mission.defendTurns || 0)) return 'win';
      break;
    case 'seize':
      if (mission.seizeTile) {
        const [sx, sy] = mission.seizeTile;
        if (players.some((u) => u.x === sx && u.y === sy)) return 'win';
      }
      break;
    case 'escape':
      if (mission.escapeTile && lord && lord.hp > 0) {
        const [ex, ey] = mission.escapeTile;
        if (lord.x === ex && lord.y === ey) return 'win';
      }
      break;
    default:
      break;
  }

  if (
    mission.turnLimit > 0 &&
    turn > mission.turnLimit &&
    mission.objective !== 'defend'
  ) {
    return 'lose';
  }
  return null;
}

/** One-line objective description for the HUD, with live counters. */
export function objectiveText(mission, turn, units) {
  if (!mission) return '';
  const enemiesLeft = units ? living(units, 'enemy').length : null;
  let text;
  switch (mission.objective) {
    case 'rout':
      text = enemiesLeft === null
        ? 'Rout the enemy — defeat every foe'
        : 'Rout the enemy — ' + enemiesLeft + ' foe' + (enemiesLeft === 1 ? '' : 's') + ' remain';
      break;
    case 'boss':
      text = 'Defeat the enemy commander';
      break;
    case 'defend': {
      const left = Math.max(0, (mission.defendTurns || 0) - turn + 1);
      text = 'Hold the line — survive ' + left + ' more turn' + (left === 1 ? '' : 's');
      break;
    }
    case 'seize':
      text = 'Seize the marked tile with any unit';
      break;
    case 'escape':
      text = 'Guide the Bannerlord to the escape tile';
      break;
    default:
      text = 'Win the battle';
      break;
  }
  if (mission.turnLimit > 0 && mission.objective !== 'defend') {
    const left = Math.max(0, mission.turnLimit - turn + 1);
    text += ' · ' + left + ' turn' + (left === 1 ? '' : 's') + ' left';
  }
  return text;
}
