-- Runs Path of Building PoE2 without its window and answers the app's requests with Path of Building's own numbers.
-- The host calls divbelt_call(op, argsJson) and gets a JSON string back; nothing here calculates on its own.

-- Path of Building prints freely; keep stdout for the host's log only.
print = function(...)
	local parts = {}
	for i = 1, select("#", ...) do parts[i] = tostring(select(i, ...)) end
	io.stderr:write(table.concat(parts, "\t"), "\n")
end

package.path = package.path .. ";lua/?.lua;lua/?/init.lua"
package.cpath = package.cpath .. ";./?.dll"
arg = {}
-- HeadlessWrapper waits on stdin after a startup error; never block.
io.read = function() return "" end

dofile("HeadlessWrapper.lua")

local dkjson = require("dkjson")
local t_insert = table.insert

local startupError = __mainObject__ and __mainObject__.promptMsg or nil
divbelt_startup_error = startupError

local P = {}
local loaded = { key = nil, base = nil, originals = nil }

local function finite(v)
	return type(v) == "number" and v == v and v ~= math.huge and v ~= -math.huge
end

local function stripColour(s)
	if type(s) ~= "string" then return "" end
	return (s:gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", ""))
end

-- The output's numbers; a minion skill's numbers come as "Minion:<stat>".
local function numbers(out)
	local res = {}
	if type(out) ~= "table" then return res end
	for k, v in pairs(out) do
		if type(k) == "string" and finite(v) then res[k] = v end
	end
	if type(out.Minion) == "table" then
		for k, v in pairs(out.Minion) do
			if type(k) == "string" and finite(v) then res["Minion:" .. k] = v end
		end
	end
	return res
end

local function recalc()
	build.buildFlag = true
	runCallback("OnFrame")
end

local function groups()
	return build.skillsTab.socketGroupList
end

local function activeNames(group)
	local names = {}
	for i, s in ipairs(group.displaySkillList or {}) do
		local ge = s.activeEffect and s.activeEffect.grantedEffect
		names[i] = ge and ge.name or "Skill"
	end
	return names
end

local function groupLabel(index, group)
	if type(group.label) == "string" and group.label ~= "" then return stripColour(group.label) end
	local names = activeNames(group)
	if #names > 0 then return table.concat(names, ", ") end
	local g = group.gemList and group.gemList[1]
	if g and g.nameSpec and g.nameSpec ~= "" then return g.nameSpec end
	return "Skill group " .. tostring(index)
end

local function configInput()
	local ct = build.configTab
	if ct.configSets and ct.activeConfigSetId and ct.configSets[ct.activeConfigSetId] then
		return ct.configSets[ct.activeConfigSetId].input
	end
	return ct.input
end

local NUMBER_TYPES = { count = true, countAllowZero = true, integer = true, float = true }

local function configKind(v)
	if v.type == "check" then return "check" end
	if v.type == "list" then return "list" end
	if NUMBER_TYPES[v.type] then return "number" end
	return nil
end

local function configVars()
	local list = {}
	local section = ""
	for _, v in ipairs(require("Modules.ConfigOptions")) do
		if v.section then section = v.section end
		if v.var and configKind(v) then t_insert(list, { def = v, section = section }) end
	end
	return list
end

local function findConfig(var)
	for _, e in ipairs(configVars()) do
		if e.def.var == var then return e.def end
	end
	return nil
end

-- The options Path of Building shows for this build, plus any the user set.
local function configView(edits)
	local input = configInput()
	local controls = build.configTab.varControls or {}
	local res = {}
	for _, e in ipairs(configVars()) do
		local v = e.def
		local control = controls[v.var]
		local shown = control and (not control.IsShown or control:IsShown())
		if shown or (edits and edits[v.var] ~= nil) then
			local entry = {
				var = v.var,
				label = stripColour(v.label or v.var),
				section = stripColour(e.section),
				kind = configKind(v),
				value = input[v.var],
			}
			if entry.kind == "list" then
				entry.options = {}
				for _, o in ipairs(v.list or {}) do
					t_insert(entry.options, { value = o.val, label = stripColour(o.label) })
				end
				if entry.value == nil then entry.value = build.configTab:GetDefaultState(v.var) end
				if entry.value == nil and entry.options[1] then entry.value = entry.options[1].value end
			elseif entry.kind == "check" and entry.value == nil then
				entry.value = build.configTab:GetDefaultState(v.var, "boolean") and true or false
			end
			t_insert(res, entry)
		end
	end
	return res
end

---------------------------------------------------------------------------
-- Changes to gems, skill groups, passives and items, ported from pob-mcp's pob_ops.lua.
-- The app keeps them in order with the build's edits; every load replays them on the imported build.
---------------------------------------------------------------------------

local function gemInfo(gem, idx)
	local gd = gem.gemData
	return {
		index = idx,
		name = (gem.nameSpec ~= "" and gem.nameSpec) or (gd and gd.name) or "Gem",
		level = gem.level,
		quality = gem.quality,
		enabled = gem.enabled ~= false,
		support = gd and gd.grantedEffect and gd.grantedEffect.support and true or false,
		known = gd ~= nil,
	}
end

local function group(index)
	local g = groups()[index]
	if not g then error("There is no skill group " .. tostring(index) .. ".") end
	return g
end

local function nodeInfo(node, extra)
	local t = {
		id = node.id,
		name = node.dn,
		type = node.type,
		allocated = node.alloc and true or false,
		ascendancy = node.ascendancyName,
		distance = node.pathDist,
		stats = node.sd,
	}
	if extra then for k, v in pairs(extra) do t[k] = v end end
	return t
end

local function findNode(ref)
	local nodes = build.spec.nodes
	local id = tonumber(ref)
	if id then
		local n = nodes[id]
		if not n then error("There is no passive with id " .. tostring(ref) .. ".") end
		return n
	end
	local q = tostring(ref):lower()
	local exact = {}
	for _, n in pairs(nodes) do
		if n.dn and n.dn:lower() == q then t_insert(exact, n) end
	end
	if #exact == 1 then return exact[1] end
	if #exact > 1 then
		local ids = {}
		for _, n in ipairs(exact) do t_insert(ids, n.id) end
		table.sort(ids)
		error(string.format("%d passives are named %s (ids %s). Pass an id.", #exact, tostring(ref), table.concat(ids, ", ", 1, math.min(#ids, 15))))
	end
	error("There is no passive named " .. tostring(ref) .. ". Search the passives first.")
end

local function newItem(raw, normalise)
	local cls = new("Item")
	local item
	if type(cls.Item) == "function" then item = cls:Item(raw) else item = new("Item", raw) end
	if not item or not item.base then
		error("Path of Building could not read the item. Pass the item text as the game or Path of Building copies it.")
	end
	if normalise and item.NormaliseQuality then item:NormaliseQuality() end
	item:BuildModList()
	return item
end

local function slotNames()
	local names = {}
	for _, slot in ipairs(build.itemsTab.orderedSlots) do
		if not slot.nodeId then t_insert(names, slot.slotName) end
	end
	return names
end

local function findSlot(name)
	local slots = build.itemsTab.slots
	if slots[name] and not slots[name].nodeId then return slots[name] end
	local q = tostring(name):lower()
	for sname, slot in pairs(slots) do
		if not slot.nodeId and sname:lower() == q then return slot end
	end
	error("There is no item slot " .. tostring(name) .. ". Slots: " .. table.concat(slotNames(), ", ") .. ".")
end

local CHANGE = {}

-- Adds a gem by name, or changes the gem at an index: its name, level, quality or on/off.
function CHANGE.set_gem(a)
	local g = group(a.group)
	local st = build.skillsTab
	local gem
	if a.gem then
		gem = g.gemList[a.gem]
		if not gem then error("Skill group " .. a.group .. " has no gem " .. tostring(a.gem) .. ".") end
	end
	if a.name then
		local err, gemData = st:FindSkillGem(a.name)
		if err then error(err) end
		if not gem then
			gem = { nameSpec = "", level = 1, quality = st.defaultGemQuality or 0, enabled = true, enableGlobal1 = true, enableGlobal2 = true, count = 1, new = true, corrupted = false, corruptLevel = 0 }
			t_insert(g.gemList, gem)
		end
		gem.gemId = gemData.id
		gem.skillId = nil
		gem.nameSpec = gemData.nameSpec or gemData.name
		st:ProcessSocketGroup(g)
		gem.level = st:ProcessGemLevel(gem.gemData)
		gem.naturalMaxLevel = gem.level
	elseif not gem then
		error("Pass a gem index to change a gem, or a name to add one.")
	end
	if a.level then gem.level = a.level end
	if a.quality then gem.quality = a.quality end
	if a.enabled ~= nil and a.enabled ~= dkjson.null then gem.enabled = a.enabled end
	st:ProcessSocketGroup(g)
	local idx
	for i, x in ipairs(g.gemList) do if x == gem then idx = i end end
	return gemInfo(gem, idx)
end

function CHANGE.remove_gem(a)
	local g = group(a.group)
	if not g.gemList[a.gem] then error("Skill group " .. a.group .. " has no gem " .. tostring(a.gem) .. ".") end
	local removed = gemInfo(g.gemList[a.gem], a.gem)
	table.remove(g.gemList, a.gem)
	build.skillsTab:ProcessSocketGroup(g)
	return { removed = removed }
end

function CHANGE.add_group(a)
	local g = { label = a.label or "", enabled = true, includeInFullDPS = a.includeInFullDps and true or false, gemList = {}, mainActiveSkill = 1, mainActiveSkillCalcs = 1, set1 = true, set2 = true }
	t_insert(groups(), g)
	build.skillsTab:ProcessSocketGroup(g)
	local idx = #groups()
	for _, name in ipairs(a.gems or {}) do CHANGE.set_gem({ group = idx, name = name }) end
	return { group = idx, label = groupLabel(idx, g) }
end

function CHANGE.remove_group(a)
	group(a.group)
	local list = groups()
	local label = groupLabel(a.group, list[a.group])
	table.remove(list, a.group)
	if build.mainSocketGroup == a.group then build.mainSocketGroup = 1
	elseif build.mainSocketGroup > a.group then build.mainSocketGroup = build.mainSocketGroup - 1 end
	return { removed = a.group, label = label }
end

function CHANGE.set_group(a)
	local g = group(a.group)
	if a.enabled ~= nil and a.enabled ~= dkjson.null then g.enabled = a.enabled end
	if a.includeInFullDps ~= nil and a.includeInFullDps ~= dkjson.null then g.includeInFullDPS = a.includeInFullDps end
	if type(a.label) == "string" then g.label = a.label end
	build.skillsTab:ProcessSocketGroup(g)
	return { group = a.group, label = groupLabel(a.group, g), enabled = g.enabled ~= false, includeInFullDps = g.includeInFullDPS and true or false }
end

function CHANGE.allocate(a)
	local done, skipped = {}, {}
	for _, ref in ipairs(a.nodes or {}) do
		local n = findNode(ref)
		if n.alloc then
			t_insert(skipped, { node = n.dn, id = n.id, reason = "already allocated" })
		elseif not n.path then
			t_insert(skipped, { node = n.dn, id = n.id, reason = "no path to it from the tree" })
		else
			local points = #n.path
			build.spec:AllocNode(n)
			if n.alloc then t_insert(done, { node = n.dn, id = n.id, points = points })
			else t_insert(skipped, { node = n.dn, id = n.id, reason = "Path of Building refused it" }) end
		end
	end
	if #done == 0 then error("No passive was allocated: " .. dkjson.encode(skipped)) end
	build.spec:AddUndoState()
	local used, ascUsed = build.spec:CountAllocNodes()
	return { allocated = done, skipped = skipped, pointsUsed = used, ascendancyPointsUsed = ascUsed }
end

function CHANGE.deallocate(a)
	local done, skipped = {}, {}
	for _, ref in ipairs(a.nodes or {}) do
		local n = findNode(ref)
		if not n.alloc then
			t_insert(skipped, { node = n.dn, id = n.id, reason = "not allocated" })
		else
			local removed = #(n.depends or {})
			build.spec:DeallocNode(n)
			t_insert(done, { node = n.dn, id = n.id, nodesRemoved = removed })
		end
	end
	if #done == 0 then error("No passive was freed: " .. dkjson.encode(skipped)) end
	build.spec:AddUndoState()
	local used, ascUsed = build.spec:CountAllocNodes()
	return { deallocated = done, skipped = skipped, pointsUsed = used, ascendancyPointsUsed = ascUsed }
end

function CHANGE.equip(a)
	local it = build.itemsTab
	local item = newItem(a.raw, a.normaliseQuality)
	local slotName = a.slot
	if not slotName or slotName == dkjson.null then
		for _, slot in ipairs(it.orderedSlots) do
			if not slot.nodeId and it:IsItemValidForSlot(item, slot.slotName) then slotName = slot.slotName break end
		end
		if not slotName then error("The item fits no slot. Pass a slot.") end
	end
	local slot = findSlot(slotName)
	if not it:IsItemValidForSlot(item, slot.slotName) then error("The item does not fit the slot " .. slot.slotName .. ".") end
	it:AddItem(item, true)
	slot:SetSelItemId(item.id)
	it:PopulateSlots()
	it:AddUndoState()
	return { slot = slot.slotName, name = item.name }
end

function CHANGE.unequip(a)
	local slot = findSlot(a.slot)
	slot:SetSelItemId(0)
	build.itemsTab:PopulateSlots()
	return { slot = slot.slotName }
end

-- The change list as the app sent it: a key for comparing, and the list itself.
local function changeKey(changes)
	local ids = {}
	for i, c in ipairs(changes or {}) do ids[i] = tostring(c.id) end
	return table.concat(ids, ",")
end

local function runChange(c)
	local fn = CHANGE[c.op]
	if not fn then error("Unknown change " .. tostring(c.op) .. ".") end
	return fn(c.args or {})
end

-- In Auto mode Path of Building moves the level to fit the points used; changes compare at the build's own level.
local function holdLevel()
	build.characterLevelAutoMode = false
end

local function load(key, xml, changes)
	local main = __mainObject__.main
	main.popups = main.popups or {}
	local before = #main.popups
	loadBuildFromXML(xml, "DivBelt")
	local msgs = {}
	for i = before + 1, #main.popups do
		local p = main.popups[i]
		t_insert(msgs, stripColour(tostring(p and (p.msg or p.title) or "popup")))
	end
	for i = #main.popups, before + 1, -1 do table.remove(main.popups, i) end
	-- each load makes a whole new set of tables; collect the old build now so memory stays flat
	collectgarbage("collect")
	collectgarbage("collect")
	if not (build and build.calcsTab and build.calcsTab.mainOutput) then
		error("Path of Building could not load the build. " .. table.concat(msgs, " "))
	end
	-- the numbers as imported, before any change
	loaded.base = numbers(build.calcsTab.mainOutput)
	loaded.changeErrors = {}
	if changes and #changes > 0 then
		holdLevel()
		for _, c in ipairs(changes) do
			local ok, err = pcall(runChange, c)
			if not ok then
				t_insert(loaded.changeErrors, { id = c.id, error = (tostring(err):gsub("^[^:]+%.lua:%d+: ", "")) })
			end
		end
		recalc()
	end
	-- the edits work on top of the changed build
	local input = configInput()
	local originals = { config = {} }
	for k, v in pairs(input) do originals.config[k] = v end
	originals.mainGroup = build.mainSocketGroup
	originals.groupSkills = {}
	for i, g in ipairs(groups()) do originals.groupSkills[i] = g.mainActiveSkill or 1 end
	originals.level = build.characterLevel
	originals.levelAuto = build.characterLevelAutoMode
	loaded.key = key
	loaded.changes = changeKey(changes)
	loaded.originals = originals
	loaded.applied = { config = {}, mainSkill = originals.groupSkills[originals.mainGroup] }
end

local function setLevel(level, auto)
	build.characterLevel = level
	build.characterLevelAutoMode = auto and true or false
	if build.controls and build.controls.characterLevel then
		build.controls.characterLevel:SetText(tostring(level))
	end
	build.configTab:UpdateLevel()
end

-- Brings the loaded build to the wanted edits; an edit that is gone puts the build's own value back.
local function apply(edits)
	local o = loaded.originals
	local a = loaded.applied
	local changed = false
	local wantGroup = edits.mainGroup or o.mainGroup
	local list = groups()
	if not list[wantGroup] then wantGroup = o.mainGroup end
	local wantSkill = edits.mainSkill or o.groupSkills[wantGroup] or 1
	if list[wantGroup] and (build.mainSocketGroup ~= wantGroup or a.mainSkill ~= wantSkill) then
		for i, g in ipairs(list) do g.mainActiveSkill = o.groupSkills[i] or g.mainActiveSkill end
		build.mainSocketGroup = wantGroup
		list[wantGroup].mainActiveSkill = wantSkill
		a.mainSkill = wantSkill
		changed = true
	end
	local wantLevel = edits.level or o.level
	if build.characterLevel ~= wantLevel then
		setLevel(wantLevel, edits.level == nil and o.levelAuto)
		changed = true
	end
	local input = configInput()
	local want = edits.config or {}
	local touched = false
	for var, value in pairs(want) do
		if value == dkjson.null then value = nil end
		local def = findConfig(var)
		if def and input[var] ~= value then
			input[var] = value
			a.config[var] = true
			touched = true
		end
	end
	for var in pairs(a.config) do
		if want[var] == nil then
			input[var] = o.config[var]
			a.config[var] = nil
			touched = true
		end
	end
	if touched then
		build.configTab:BuildModList()
		changed = true
	end
	if changed then recalc() end
end

local function view(edits)
	local list = {}
	for i, g in ipairs(groups()) do
		t_insert(list, { index = i, label = groupLabel(i, g), enabled = g.enabled ~= false, skills = activeNames(g) })
	end
	local g = groups()[build.mainSocketGroup]
	return {
		stats = numbers(build.calcsTab.mainOutput),
		base = loaded.base,
		groups = list,
		mainGroup = build.mainSocketGroup,
		mainSkill = g and g.mainActiveSkill or 1,
		level = build.characterLevel,
		config = configView(edits.config),
		changeErrors = loaded.changeErrors,
	}
end

-- Loads the build when another build or another change list is wanted, then applies the edits.
local function ensure(a)
	if startupError then error(stripColour(startupError)) end
	local edits = a.edits or {}
	if loaded.key ~= a.key or loaded.changes ~= changeKey(edits.changes) then
		if not a.xml then error("No build is loaded.") end
		load(a.key, a.xml, edits.changes)
	end
	apply(edits)
	return edits
end

function P.sync(a)
	return view(ensure(a))
end

-- Tries changes on the build with its edits and answers each result with the numbers before and after.
-- The build reloads on the next request, so a try never stays; the app keeps a change by adding it to the edits.
function P.try_changes(a)
	ensure(a)
	holdLevel()
	local before = numbers(build.calcsTab.mainOutput)
	local results = {}
	local okAll = true
	for i, c in ipairs(a.changes or {}) do
		local ok, res = pcall(runChange, c)
		if ok then results[i] = { ok = true, result = res }
		else
			okAll = false
			results[i] = { ok = false, error = (tostring(res):gsub("^[^:]+%.lua:%d+: ", "")) }
		end
	end
	recalc()
	local after = numbers(build.calcsTab.mainOutput)
	loaded.key = nil
	return { ok = okAll, results = results, before = before, after = after }
end

function P.list_skills(a)
	ensure(a)
	local res = {}
	for i, g in ipairs(groups()) do
		local gems = {}
		for j, gem in ipairs(g.gemList or {}) do gems[j] = gemInfo(gem, j) end
		t_insert(res, {
			index = i,
			label = groupLabel(i, g),
			enabled = g.enabled ~= false,
			includeInFullDps = g.includeInFullDPS and true or false,
			main = i == build.mainSocketGroup,
			source = g.source,
			skills = activeNames(g),
			gems = gems,
		})
	end
	return res
end

function P.search_nodes(a)
	ensure(a)
	local q = (a.query or ""):lower()
	local res = {}
	for _, n in pairs(build.spec.nodes) do
		if n.dn and n.type ~= "ClassStart" and n.type ~= "AscendClassStart" then
			local hit = q == "" or n.dn:lower():find(q, 1, true)
			if not hit then
				for _, line in ipairs(n.sd or {}) do
					if line:lower():find(q, 1, true) then hit = true break end
				end
			end
			if hit and (a.type == nil or (n.type or ""):lower() == a.type:lower())
				and (a.allocated == nil or (n.alloc and true or false) == a.allocated)
				and (a.maxDistance == nil or n.alloc or (n.pathDist or 1000) <= a.maxDistance) then
				t_insert(res, nodeInfo(n))
			end
		end
	end
	table.sort(res, function(x, y)
		if x.allocated ~= y.allocated then return x.allocated end
		if (x.distance or 1000) ~= (y.distance or 1000) then return (x.distance or 1000) < (y.distance or 1000) end
		return x.id < y.id
	end)
	local out = {}
	for i = 1, math.min(a.limit or 40, #res) do out[i] = res[i] end
	return { total = #res, nodes = out }
end

function P.list_items(a)
	ensure(a)
	local it = build.itemsTab
	local res = {}
	for _, slot in ipairs(it.orderedSlots) do
		local id = slot.selItemId
		if slot.nodeId then id = build.spec.jewels[slot.nodeId] or id end
		local item = id and id ~= 0 and it.items[id]
		if item and (not slot.nodeId or build.spec.allocNodes[slot.nodeId]) then
			local entry = { slot = slot.slotName, name = item.name, rarity = item.rarity, base = item.baseName }
			if a.raw then entry.raw = item:BuildRaw() end
			t_insert(res, entry)
		end
	end
	return { slots = res, emptySlots = (function()
		local empty = {}
		for _, slot in ipairs(it.orderedSlots) do
			if not slot.nodeId and (not slot.selItemId or slot.selItemId == 0) then t_insert(empty, slot.slotName) end
		end
		return empty
	end)() }
end

function P.get_item(a)
	ensure(a)
	local slot = findSlot(a.slot)
	local item = build.itemsTab.items[slot.selItemId]
	if not item then error("Nothing is worn in " .. slot.slotName .. ".") end
	return { slot = slot.slotName, name = item.name, raw = item:BuildRaw() }
end

local function statValue(out, stat)
	local v = out[stat]
	local minion = stat:match("^Minion:(.+)$")
	if minion then v = type(out.Minion) == "table" and out.Minion[minion] or nil end
	if type(v) ~= "number" or not finite(v) then return 0 end
	return v
end

-- The item in each slot it fits, with the change of every stat; the build does not change.
function P.compare_item(a)
	ensure(a)
	local it = build.itemsTab
	local item = newItem(a.raw, a.normaliseQuality)
	local calcFunc, base = build.calcsTab:GetMiscCalculator()
	local res = {}
	for _, slot in ipairs(it.orderedSlots) do
		if not slot.nodeId and (a.slot == nil or slot.slotName:lower() == tostring(a.slot):lower()) and it:IsItemValidForSlot(item, slot.slotName) then
			local out = calcFunc({ repSlotName = slot.slotName, repItem = item }, true)
			local cur = it.items[slot.selItemId]
			t_insert(res, { slot = slot.slotName, replacing = cur and cur.name or nil, before = numbers(base), after = numbers(out) })
		end
	end
	if #res == 0 then error("The item fits " .. (a.slot and ("not " .. tostring(a.slot)) or "no slot") .. ".") end
	return { name = item.name, slots = res }
end

-- The damage to rank by when none is named: Full DPS, else the main skill's, else its minions'.
local function damageStat(out)
	for _, stat in ipairs({ "FullDPS", "CombinedDPS", "Minion:CombinedDPS" }) do
		if statValue(out, stat) > 0 then return stat end
	end
	return "CombinedDPS"
end

-- Passives ranked by the change of one stat: unallocated ones with their path, or allocated ones with what depends on them.
function P.rank_nodes(a)
	ensure(a)
	local calcFunc, base = build.calcsTab:GetMiscCalculator()
	local stat = a.stat or damageStat(base)
	local useFull = stat == "FullDPS"
	local baseVal = statValue(base, stat)
	local maxDist = a.maxDistance or 6
	local mode = a.mode or "add"
	local typeFilter = a.type and a.type:lower()
	local res = {}
	local cache = {}
	for _, n in pairs(build.spec.nodes) do
		local ok = n.modKey and n.modKey ~= "" and n.type ~= "ClassStart" and n.type ~= "AscendClassStart"
			and (typeFilter == nil or (n.type or ""):lower() == typeFilter)
			and (a.includeAscendancy or not n.ascendancyName)
		if ok and mode == "add" and not n.alloc and n.path and (n.pathDist or 1000) <= maxDist then
			local pathNodes, key = {}, {}
			for _, pn in ipairs(n.path) do pathNodes[pn] = true; t_insert(key, pn.id) end
			table.sort(key)
			local k = table.concat(key, ",")
			if not cache[k] then cache[k] = calcFunc({ addNodes = pathNodes }, useFull) end
			local v = statValue(cache[k], stat) - baseVal
			local pts = #n.path
			t_insert(res, nodeInfo(n, { change = v, points = pts, perPoint = v / math.max(pts, 1), percent = baseVal ~= 0 and v / baseVal * 100 or 0 }))
		elseif ok and mode == "remove" and n.alloc then
			local rem, pts = {}, 0
			for _, dn in ipairs(n.depends or { n }) do rem[dn] = true; pts = pts + 1 end
			local v = statValue(calcFunc({ removeNodes = rem }, useFull), stat) - baseVal
			t_insert(res, nodeInfo(n, { change = v, points = pts, perPoint = v / math.max(pts, 1), percent = baseVal ~= 0 and v / baseVal * 100 or 0 }))
		end
	end
	local key = a.perPoint == false and "change" or "perPoint"
	if mode == "add" then table.sort(res, function(x, y) return x[key] > y[key] end)
	else table.sort(res, function(x, y) return x[key] > y[key] end) end
	local top = {}
	for i = 1, math.min(a.top or 20, #res) do top[i] = res[i] end
	return { stat = stat, base = baseVal, mode = mode, evaluated = #res, sortedBy = key, nodes = top }
end

-- Support gems ranked by the change of one stat in a skill group, each tried on its own; the group does not change.
function P.rank_supports(a)
	ensure(a)
	local index = a.group or build.mainSocketGroup
	local g = group(index)
	local st = build.skillsTab
	local calcFunc, base = build.calcsTab:GetMiscCalculator()
	local stat = a.stat or damageStat(base)
	local useFull = stat == "FullDPS"
	local baseVal = statValue(base, stat)
	local have = {}
	for _, gem in ipairs(g.gemList) do if gem.gemData then have[gem.gemData.name] = true end end
	local candidates = {}
	if a.candidates then
		for _, name in ipairs(a.candidates) do
			local err, gd = st:FindSkillGem(name)
			if err then error(err) end
			t_insert(candidates, gd)
		end
	else
		for _, gd in pairs(build.data.gems) do
			local ge = gd.grantedEffect
			if ge and ge.support and not ge.hidden and not have[gd.name] and not gd.legacy then t_insert(candidates, gd) end
		end
	end
	local replaceIdx = a.replaceGem
	local replaced
	if replaceIdx then
		replaced = g.gemList[replaceIdx]
		if not replaced then error("Skill group " .. index .. " has no gem " .. tostring(replaceIdx) .. ".") end
	end
	local res = {}
	for _, gd in ipairs(candidates) do
		if not have[gd.name] then
			local gem = { nameSpec = gd.nameSpec or gd.name, gemId = gd.id, level = 1, quality = 0, enabled = true, enableGlobal1 = true, enableGlobal2 = true, count = 1, corrupted = false, corruptLevel = 0 }
			local pos
			if replaceIdx then g.gemList[replaceIdx] = gem; pos = replaceIdx
			else t_insert(g.gemList, gem); pos = #g.gemList end
			local ok, err = pcall(function()
				st:ProcessSocketGroup(g)
				gem.level = a.level or st:ProcessGemLevel(gem.gemData)
				gem.quality = st.defaultGemQuality or 0
				st:ProcessSocketGroup(g)
				local v = statValue(calcFunc({}, useFull), stat) - baseVal
				t_insert(res, { name = gd.name, level = gem.level, change = v, percent = baseVal ~= 0 and v / baseVal * 100 or 0 })
			end)
			if replaceIdx then g.gemList[replaceIdx] = replaced else table.remove(g.gemList, pos) end
			if not ok then t_insert(res, { name = gd.name, change = -1e300, error = (tostring(err):gsub("^[^:]+%.lua:%d+: ", "")) }) end
		end
	end
	st:ProcessSocketGroup(g)
	recalc()
	table.sort(res, function(x, y) return x.change > y.change end)
	local top = {}
	for i = 1, math.min(a.top or 15, #res) do
		local r = res[i]
		if r.change == -1e300 then r.change = nil end
		top[i] = r
	end
	return { group = index, label = groupLabel(index, g), stat = stat, base = baseVal, replacing = replaced and replaced.nameSpec, evaluated = #res, supports = top }
end

-- The first positive damage figure in the order Path of Building ranks them, then the minion's.
local function bestDps(out)
	if type(out) ~= "table" then return nil end
	for _, key in ipairs({ "FullDPS", "TotalDPS", "WithDotDPS", "CombinedDPS", "TotalDot", "AverageHit" }) do
		if finite(out[key]) and out[key] > 0 then return out[key] end
	end
	if out.Minion then return bestDps(out.Minion) end
	return nil
end

-- Each enabled skill group in turn as the main skill, then the chosen main skill again.
function P.skill_dps(a)
	ensure(a)
	local res = {}
	local keep = build.mainSocketGroup
	for i, g in ipairs(groups()) do
		if g.enabled ~= false then
			local ok = pcall(function()
				build.mainSocketGroup = i
				build.calcsTab:BuildOutput(true)
			end)
			local dps = ok and bestDps(build.calcsTab.mainOutput)
			if dps then
				local label = groupLabel(i, g)
				if not res[label] or dps > res[label] then res[label] = dps end
			end
		end
	end
	build.mainSocketGroup = keep
	pcall(function() build.calcsTab:BuildOutput(true) end)
	return res
end

function divbelt_call(name, argsJson)
	local fn = P[name]
	if not fn then return dkjson.encode({ ok = false, error = "Unknown request " .. tostring(name) }) end
	local args = (argsJson and argsJson ~= "") and dkjson.decode(argsJson, 1, dkjson.null) or {}
	local ok, res = xpcall(function() return fn(args) end, function(e)
		return { msg = (tostring(e):gsub('^%[string "[^"]*"%]:%d+: ', ""):gsub("^[^:]+%.lua:%d+: ", "")), tb = debug.traceback("", 2) }
	end)
	if ok then
		local s, err = dkjson.encode({ ok = true, result = res }, {
			exception = function(_, value) return dkjson.quotestring(tostring(value)) end,
		})
		if s then return s end
		return dkjson.encode({ ok = false, error = "The answer could not be encoded: " .. tostring(err) })
	end
	return dkjson.encode({ ok = false, error = res.msg, detail = res.tb })
end
