function getMaxLevel(item) {
    if (!item) {
        return DEFAULT_MAX_LEVEL;
    }

    return typeof item.maxLevel === 'number' ? item.maxLevel : DEFAULT_MAX_LEVEL;
}

function isAtMaxLevel(item) {
    return (item.level || 0) >= getMaxLevel(item);
}

function getResourceCostForLevel(baseCost, level) {
    if (!baseCost) {
        return null;
    }

    var multiplier = 1 + ((level || 0) * 0.5);
    return {
        gold: Math.round((baseCost.gold || 0) * multiplier),
        wood: Math.round((baseCost.wood || 0) * multiplier),
        stone: Math.round((baseCost.stone || 0) * multiplier),
        food: 0
    };
}

function canAffordResourceCost(cost) {
    if (!cost) {
        return false;
    }

    return Object.keys(cost).every(function (resourceName) {
        if ((cost[resourceName] || 0) <= 0) {
            return true;
        }

        return (playerResources[resourceName] || 0) >= cost[resourceName];
    });
}

function getScienceCost(scienceKey) {
    var discovery = scienceDiscoveries[scienceKey];
    if (!discovery || !discovery.baseCost || isAtMaxLevel(discovery)) {
        return null;
    }

    var nextLevel = (discovery.level || 0) + 1;
    return getResourceCostForLevel(discovery.baseCost, nextLevel - 1);
}

function purchaseScience(scienceKey) {
    var discovery = scienceDiscoveries[scienceKey];
    if (!discovery || isAtMaxLevel(discovery)) {
        return false;
    }

    var cost = getScienceCost(scienceKey);
    if (!cost || !canAffordResourceCost(cost)) {
        return false;
    }

    Object.keys(cost).forEach(function (resourceName) {
        if ((cost[resourceName] || 0) > 0) {
            playerResources[resourceName] -= cost[resourceName];
        }
    });

    discovery.level = (discovery.level || 0) + 1;
    updateResourceDisplay();
    updateCapitalIncomeSummary();
    renderCapitalPanels();
    return true;
}

window.purchaseScience = purchaseScience;

var CapitalConstruction = {
    activeBuildingKey: null,
    activeActionId: null
};

function getBuildingDuration(buildingKey) {
    var building = capitalBuildings[buildingKey];
    if (!building) {
        return null;
    }

    return 30000 * ((building.level || 0) + 1);
}

function getBuildingCost(buildingKey) {
    var building = capitalBuildings[buildingKey];
    if (!building || !building.baseCost || isAtMaxLevel(building)) {
        return null;
    }

    return getResourceCostForLevel(building.baseCost, building.level || 0);
}

function startBuildingConstruction(buildingKey, resumeState) {
    var building = capitalBuildings[buildingKey];
    if (!building || isAtMaxLevel(building) || CapitalConstruction.activeBuildingKey) {
        return false;
    }

    var durationMs = resumeState && typeof resumeState.durationMs === 'number'
        ? resumeState.durationMs
        : getBuildingDuration(buildingKey);
    var remainingMs = resumeState && typeof resumeState.remainingMs === 'number'
        ? resumeState.remainingMs
        : durationMs;
    var actionId = resumeState && resumeState.actionId
        ? resumeState.actionId
        : 'construction-' + Date.now() + '-' + Math.random().toString(16).slice(2);

    CapitalConstruction.activeBuildingKey = buildingKey;
    CapitalConstruction.activeActionId = actionId;

    GameNotifications.startProgress('Constructing ' + building.name + '...', durationMs, 'info', function () {
        if (CapitalConstruction.activeActionId !== actionId) {
            return;
        }

        building.level = (building.level || 0) + 1;
        CapitalConstruction.activeBuildingKey = null;
        CapitalConstruction.activeActionId = null;
        updateResourceDisplay();
        updateCapitalIncomeSummary();
        renderCapitalPanels();
        GameNotifications.add(building.name + ' construction complete.', 'success');
    }, {
        id: actionId,
        actionType: 'construction',
        buildingKey: buildingKey,
        resumeRemainingMs: remainingMs
    });

    updateResourceDisplay();
    return true;
}

function purchaseBuilding(buildingKey) {
    var building = capitalBuildings[buildingKey];
    if (!building || isAtMaxLevel(building)) {
        return false;
    }

    if (CapitalConstruction.activeBuildingKey) {
        return false;
    }

    var cost = getBuildingCost(buildingKey);
    if (!cost || !canAffordResourceCost(cost)) {
        return false;
    }

    Object.keys(cost).forEach(function (resourceName) {
        if ((cost[resourceName] || 0) > 0) {
            playerResources[resourceName] -= cost[resourceName];
        }
    });

    return startBuildingConstruction(buildingKey);
}

window.purchaseBuilding = purchaseBuilding;

function resumeBuildingConstruction(buildingKey, resumeState) {
    if (!resumeState || typeof resumeState.durationMs !== 'number' || typeof resumeState.remainingMs !== 'number') {
        return false;
    }

    return startBuildingConstruction(buildingKey, resumeState);
}

window.resumeBuildingConstruction = resumeBuildingConstruction;

function renderScientistDiscoveryPanel() {
    var panel = document.getElementById('scientist-discoveries');
    var laboratoryLevel = (capitalBuildings.laboratory && capitalBuildings.laboratory.level) || 0;
    var scientistNav = document.getElementById('nav-scientist');
    var scientistPage = document.getElementById('page-scientist');
    var isLocked = laboratoryLevel < 1;

    if (scientistNav) {
        scientistNav.hidden = isLocked;
    }

    if (scientistPage) {
        scientistPage.hidden = isLocked;
        if (isLocked && scientistPage.classList.contains('active') && typeof PageNavigation !== 'undefined') {
            PageNavigation.showPage('page-capital');
        }
    }

    if (!panel) {
        return;
    }

    var entries = Object.keys(scienceDiscoveries).map(function (scienceKey) {
        var discovery = scienceDiscoveries[scienceKey];
        var cost = getScienceCost(scienceKey);
        var canAfford = cost ? canAffordResourceCost(cost) : false;
        var isMaxed = isAtMaxLevel(discovery);
        var buttonText = isMaxed ? discovery.name + ' (Maxed)' : discovery.name + ' (Lv. ' + (discovery.level || 0) + ')';
        var costText = isMaxed ? 'Max level reached' : 'Cost: ' + cost.gold + ' Gold / ' + cost.wood + ' Wood / ' + cost.stone + ' Stone';

        return `
            <div class="science-discovery-item">
                <div class="science-discovery-name">${discovery.name}</div>
                <div class="science-discovery-meta">Level: ${discovery.level || 0} / ${getMaxLevel(discovery)} | ${costText}</div>
                <button type="button" class="action-button" onclick="purchaseScience('${scienceKey}')" ${isMaxed || !canAfford ? 'disabled' : ''}>
                    ${buttonText}
                </button>
            </div>
        `;
    });

    panel.innerHTML = entries.join('');
}

window.renderScientistDiscoveryPanel = renderScientistDiscoveryPanel;

function renderCapitalBuildingPanel() {
    var panel = document.getElementById('capital-buildings');
    if (!panel) {
        return;
    }

    var entries = Object.keys(capitalBuildings).map(function (buildingKey) {
        var building = capitalBuildings[buildingKey];
        var cost = getBuildingCost(buildingKey);
        var canAfford = cost ? canAffordResourceCost(cost) : false;
        var isMaxed = isAtMaxLevel(building);
        var isConstructing = CapitalConstruction.activeBuildingKey === buildingKey;
        var isConstructionBlocked = CapitalConstruction.activeBuildingKey && !isConstructing;
        var actionDisabledClass = isConstructing ? ' action-disabled-by-action' : '';
        var durationMs = isMaxed ? null : getBuildingDuration(buildingKey);
        var buildTimeText = durationMs ? ' | Build time: ' + (durationMs / 1000) + ' sec' : '';
        var buttonText = isConstructing
            ? building.name + ' (Building...)'
            : building.name + ' (Lv. ' + (building.level || 0) + ')';
        var costText = isMaxed
            ? 'Max level reached'
            : 'Cost: ' + cost.gold + ' Gold / ' + cost.wood + ' Wood / ' + cost.stone + ' Stone' + buildTimeText;
        var buttonMarkup = isMaxed ? '' : `
            <button type="button" class="action-button${actionDisabledClass}" onclick="purchaseBuilding('${buildingKey}')" ${!canAfford || isConstructionBlocked || isConstructing ? 'disabled' : ''}>
                ${buttonText}
            </button>
        `;

        return `
            <div class="science-discovery-item">
                <div class="science-discovery-name">${building.name}</div>
                <div class="science-discovery-meta">Level: ${building.level || 0} / ${getMaxLevel(building)} | ${costText}</div>
                ${buttonMarkup}
            </div>
        `;
    });

    panel.innerHTML = entries.join('');
}

window.renderCapitalBuildingPanel = renderCapitalBuildingPanel;

function renderCapitalPanels() {
    renderScientistDiscoveryPanel();
    renderCapitalBuildingPanel();
    renderBarracksTrainingPanel();
}

window.renderCapitalPanels = renderCapitalPanels;

function getScoutingSpeedMultiplier() {
    var discovery = scienceDiscoveries.scoutingSpeed || { level: 0 };
    var level = discovery.level || 0;
    return Math.pow(0.7, level);
}
