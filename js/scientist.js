var ScientistExpedition = {
    activeActionId: null
};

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
    renderScientistPanels();
    return true;
}

window.purchaseScience = purchaseScience;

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

function getScientistExpeditionRewards() {
    var rewards = {
        fire: 0,
        water: 0,
        earth: 0,
        air: 0
    };
    var resourceNames = Object.keys(rewards);
    var rewardCount = Math.floor(Math.random() * 3) + 1;

    for (var i = 0; i < rewardCount; i++) {
        var resourceName = resourceNames[Math.floor(Math.random() * resourceNames.length)];
        rewards[resourceName]++;
    }

    return rewards;
}

function isValidScientistExpeditionRewards(rewards) {
    if (!rewards || typeof rewards !== 'object') {
        return false;
    }

    var resourceNames = Object.keys(scientistResources);
    if (Object.keys(rewards).some(function (resourceName) {
        return resourceNames.indexOf(resourceName) === -1;
    })) {
        return false;
    }

    var totalRewards = 0;
    return resourceNames.every(function (resourceName) {
        var amount = rewards[resourceName];
        if (!Number.isInteger(amount) || amount < 0 || amount > 3) {
            return false;
        }

        totalRewards += amount;
        return true;
    }) && totalRewards >= 1 && totalRewards <= 3;
}

function sendScientistOnExpedition(resumeState) {
    var laboratoryLevel = (capitalBuildings.laboratory && capitalBuildings.laboratory.level) || 0;
    if (laboratoryLevel < 1 || ScientistExpedition.activeActionId) {
        return false;
    }

    var isResuming = !!resumeState;
    if (isResuming && (
        typeof resumeState.durationMs !== 'number'
        || typeof resumeState.remainingMs !== 'number'
        || !isValidScientistExpeditionRewards(resumeState.rewards)
    )) {
        return false;
    }

    if (!isResuming && !canAffordResourceCost(SCIENTIST_EXPEDITION_COST)) {
        return false;
    }

    var durationMs = isResuming ? resumeState.durationMs : SCIENTIST_EXPEDITION_DURATION_MS;
    var remainingMs = isResuming ? resumeState.remainingMs : durationMs;
    var actionId = isResuming && resumeState.actionId
        ? resumeState.actionId
        : 'scientist-expedition-' + Date.now() + '-' + Math.random().toString(16).slice(2);
    var rewards = isResuming ? resumeState.rewards : getScientistExpeditionRewards();

    if (!isResuming) {
        Object.keys(SCIENTIST_EXPEDITION_COST).forEach(function (resourceName) {
            playerResources[resourceName] -= SCIENTIST_EXPEDITION_COST[resourceName];
        });
    }

    ScientistExpedition.activeActionId = actionId;
    GameNotifications.startProgress('Mad Scientist returning from an expedition...', durationMs, 'info', function () {
        if (ScientistExpedition.activeActionId !== actionId) {
            return;
        }

        Object.keys(rewards).forEach(function (resourceName) {
            scientistResources[resourceName] += rewards[resourceName];
        });
        ScientistExpedition.activeActionId = null;
        updateResourceDisplay();

        var rewardSummary = Object.keys(rewards).filter(function (resourceName) {
            return rewards[resourceName] > 0;
        }).map(function (resourceName) {
            return rewards[resourceName] + ' ' + resourceName.charAt(0).toUpperCase() + resourceName.slice(1);
        });
        GameNotifications.add('The Mad Scientist returned with ' + rewardSummary.join(', ') + '.', 'success');
    }, {
        id: actionId,
        actionType: 'scientist-expedition',
        rewards: rewards,
        resumeRemainingMs: remainingMs
    });

    if (!isResuming) {
        updateResourceDisplay();
    } else {
        renderScientistPanels();
    }
    return true;
}

window.sendScientistOnExpedition = sendScientistOnExpedition;

function renderScientistResourcesPanel() {
    var panel = document.getElementById('scientist-resources');
    if (!panel) {
        return;
    }

    panel.innerHTML = Object.keys(scientistResources).map(function (resourceName) {
        var label = resourceName.charAt(0).toUpperCase() + resourceName.slice(1);
        return '<div>' + label + ': ' + scientistResources[resourceName] + '</div>';
    }).join('');
}

function renderScientistExpeditionPanel() {
    var panel = document.getElementById('scientist-expedition');
    if (!panel) {
        return;
    }

    var canAfford = canAffordResourceCost(SCIENTIST_EXPEDITION_COST);
    var isActive = !!ScientistExpedition.activeActionId;
    panel.innerHTML = `
        <div class="science-discovery-meta">Duration: ${SCIENTIST_EXPEDITION_DURATION_MS / 1000} sec | Cost: ${SCIENTIST_EXPEDITION_COST.gold} Gold / ${SCIENTIST_EXPEDITION_COST.wood} Wood / ${SCIENTIST_EXPEDITION_COST.stone} Stone / ${SCIENTIST_EXPEDITION_COST.food} Food</div>
        <button type="button" class="action-button" onclick="sendScientistOnExpedition()" ${!canAfford || isActive ? 'disabled' : ''}>
            Send on expedition
        </button>
    `;
}

function renderScientistPanels() {
    renderScientistDiscoveryPanel();
    renderScientistResourcesPanel();
    renderScientistExpeditionPanel();
}

window.renderScientistPanels = renderScientistPanels;

function getScoutingSpeedMultiplier() {
    var discovery = scienceDiscoveries.scoutingSpeed || { level: 0 };
    var level = discovery.level || 0;
    return Math.pow(0.7, level);
}
