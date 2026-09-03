-- JoeyJii & Friends: Character Upgrade System
-- Level 1-8. Upgrade increases HP and skill effectiveness only.
-- Speed is NOT scaled by level; SPEED_BOOST remains a fixed skill effect.

CREATE TABLE IF NOT EXISTS public.character_upgrade_levels (
    level integer PRIMARY KEY,
    coin_cost integer NOT NULL CHECK (coin_cost >= 0),
    CONSTRAINT character_upgrade_level_range CHECK (level BETWEEN 1 AND 7)
);

INSERT INTO public.character_upgrade_levels (level, coin_cost)
VALUES
    (1, 1000),
    (2, 2000),
    (3, 3500),
    (4, 5500),
    (5, 8000),
    (6, 11000),
    (7, 15000)
ON CONFLICT (level) DO UPDATE SET coin_cost = EXCLUDED.coin_cost;

CREATE TABLE IF NOT EXISTS public.skill_upgrade_levels (
    skill_id integer NOT NULL REFERENCES public.skills(skill_id) ON DELETE CASCADE,
    level integer NOT NULL CHECK (level BETWEEN 1 AND 8),
    effect_value real NOT NULL,
    PRIMARY KEY (skill_id, level)
);

-- HP targets by rarity. Base HP is currently 100 for all 10 characters.
CREATE TABLE IF NOT EXISTS public.character_hp_levels (
    rarity rarity_type NOT NULL,
    level integer NOT NULL CHECK (level BETWEEN 1 AND 8),
    max_hp integer NOT NULL CHECK (max_hp > 0),
    PRIMARY KEY (rarity, level)
);

INSERT INTO public.character_hp_levels (rarity, level, max_hp)
VALUES
    ('common',1,100),('common',2,103),('common',3,106),('common',4,109),
    ('common',5,112),('common',6,115),('common',7,118),('common',8,120),
    ('rare',1,100),('rare',2,106),('rare',3,112),('rare',4,118),
    ('rare',5,124),('rare',6,130),('rare',7,135),('rare',8,140),
    ('epic',1,100),('epic',2,109),('epic',3,118),('epic',4,127),
    ('epic',5,136),('epic',6,145),('epic',7,153),('epic',8,160),
    ('legendary',1,100),('legendary',2,111),('legendary',3,122),('legendary',4,133),
    ('legendary',5,144),('legendary',6,155),('legendary',7,165),('legendary',8,175)
ON CONFLICT (rarity, level) DO UPDATE SET max_hp = EXCLUDED.max_hp;

-- Skill scaling: values are server-authoritative and read by character level.
-- Existing skill IDs from the current database are used.
INSERT INTO public.skill_upgrade_levels (skill_id, level, effect_value)
SELECT v.skill_id, v.level, v.value
FROM (VALUES
    -- 1 Revive: one revive; level scales the HP restored after revive.
    (1,1,50),(1,2,52),(1,3,55),(1,4,57),(1,5,60),(1,6,62),(1,7,65),(1,8,70),
    -- 2 Collision Damage Reduction (%).
    (2,1,20),(2,2,25),(2,3,30),(2,4,35),(2,5,40),(2,6,45),(2,7,50),(2,8,60),
    -- 3 Collision Pass chance (%).
    (3,1,15),(3,2,17),(3,3,19),(3,4,21),(3,5,23),(3,6,25),(3,7,28),(3,8,32),
    -- 4 Speed Boost: fixed +3%; level does not increase speed.
    (4,1,3),(4,2,3),(4,3,3),(4,4,3),(4,5,3),(4,6,3),(4,7,3),(4,8,3),
    -- 5 Result Score Boost (%).
    (5,1,7),(5,2,8),(5,3,9),(5,4,10),(5,5,11),(5,6,12),(5,7,14),(5,8,16),
    -- 6 Collision Score: points awarded after a successful pass.
    (6,1,100),(6,2,110),(6,3,120),(6,4,130),(6,5,140),(6,6,150),(6,7,175),(6,8,200),
    -- 7 Score Every 10 Seconds.
    (7,1,100),(7,2,110),(7,3,120),(7,4,130),(7,5,140),(7,6,150),(7,7,175),(7,8,200),
    -- 8 Score Every 5 Seconds.
    (8,1,50),(8,2,55),(8,3,60),(8,4,65),(8,5,70),(8,6,75),(8,7,85),(8,8,100)
) AS v(skill_id, level, value)
WHERE EXISTS (SELECT 1 FROM public.skills s WHERE s.skill_id = v.skill_id)
ON CONFLICT (skill_id, level) DO UPDATE SET effect_value = EXCLUDED.effect_value;
