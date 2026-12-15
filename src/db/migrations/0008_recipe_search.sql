-- Full-text index over each recipe's title, description, tags, ingredient names and step text.
-- recipe_search_doc builds a recipe's row; the triggers below rebuild it on every write that changes it.
CREATE VIRTUAL TABLE `recipe_search` USING fts5(
	recipe_id UNINDEXED,
	title,
	description,
	tags,
	ingredients,
	steps,
	tokenize = 'unicode61 remove_diacritics 2'
);
--> statement-breakpoint
CREATE VIEW `recipe_search_doc` AS
SELECT
	r.id AS recipe_id,
	r.title AS title,
	coalesce(r.description, '') AS description,
	coalesce((SELECT group_concat(t.value, ' ') FROM json_each(r.tags) t), '') AS tags,
	coalesce(
		(
			SELECT group_concat(i.name, ' ')
			FROM recipe_ingredient ri
			JOIN ingredient i ON i.id = ri.ingredient_id
			WHERE ri.recipe_id = r.id
		),
		''
	) AS ingredients,
	coalesce((SELECT group_concat(s.text, ' ') FROM recipe_step s WHERE s.recipe_id = r.id), '') AS steps
FROM recipe r;
--> statement-breakpoint
INSERT INTO recipe_search (recipe_id, title, description, tags, ingredients, steps)
SELECT recipe_id, title, description, tags, ingredients, steps FROM recipe_search_doc;
--> statement-breakpoint
CREATE TRIGGER recipe_search_recipe_insert AFTER INSERT ON recipe BEGIN
	INSERT INTO recipe_search (recipe_id, title, description, tags, ingredients, steps)
	SELECT recipe_id, title, description, tags, ingredients, steps FROM recipe_search_doc
	WHERE recipe_id = new.id;
END;
--> statement-breakpoint
CREATE TRIGGER recipe_search_recipe_update AFTER UPDATE OF title, description, tags ON recipe BEGIN
	DELETE FROM recipe_search WHERE recipe_id = new.id;
	INSERT INTO recipe_search (recipe_id, title, description, tags, ingredients, steps)
	SELECT recipe_id, title, description, tags, ingredients, steps FROM recipe_search_doc
	WHERE recipe_id = new.id;
END;
--> statement-breakpoint
CREATE TRIGGER recipe_search_recipe_delete AFTER DELETE ON recipe BEGIN
	DELETE FROM recipe_search WHERE recipe_id = old.id;
END;
--> statement-breakpoint
CREATE TRIGGER recipe_search_line_insert AFTER INSERT ON recipe_ingredient BEGIN
	DELETE FROM recipe_search WHERE recipe_id = new.recipe_id;
	INSERT INTO recipe_search (recipe_id, title, description, tags, ingredients, steps)
	SELECT recipe_id, title, description, tags, ingredients, steps FROM recipe_search_doc
	WHERE recipe_id = new.recipe_id;
END;
--> statement-breakpoint
CREATE TRIGGER recipe_search_line_update AFTER UPDATE OF recipe_id, ingredient_id ON recipe_ingredient BEGIN
	DELETE FROM recipe_search WHERE recipe_id IN (old.recipe_id, new.recipe_id);
	INSERT INTO recipe_search (recipe_id, title, description, tags, ingredients, steps)
	SELECT recipe_id, title, description, tags, ingredients, steps FROM recipe_search_doc
	WHERE recipe_id IN (old.recipe_id, new.recipe_id);
END;
--> statement-breakpoint
CREATE TRIGGER recipe_search_line_delete AFTER DELETE ON recipe_ingredient BEGIN
	DELETE FROM recipe_search WHERE recipe_id = old.recipe_id;
	INSERT INTO recipe_search (recipe_id, title, description, tags, ingredients, steps)
	SELECT recipe_id, title, description, tags, ingredients, steps FROM recipe_search_doc
	WHERE recipe_id = old.recipe_id;
END;
--> statement-breakpoint
CREATE TRIGGER recipe_search_step_insert AFTER INSERT ON recipe_step BEGIN
	DELETE FROM recipe_search WHERE recipe_id = new.recipe_id;
	INSERT INTO recipe_search (recipe_id, title, description, tags, ingredients, steps)
	SELECT recipe_id, title, description, tags, ingredients, steps FROM recipe_search_doc
	WHERE recipe_id = new.recipe_id;
END;
--> statement-breakpoint
CREATE TRIGGER recipe_search_step_update AFTER UPDATE OF recipe_id, text ON recipe_step BEGIN
	DELETE FROM recipe_search WHERE recipe_id IN (old.recipe_id, new.recipe_id);
	INSERT INTO recipe_search (recipe_id, title, description, tags, ingredients, steps)
	SELECT recipe_id, title, description, tags, ingredients, steps FROM recipe_search_doc
	WHERE recipe_id IN (old.recipe_id, new.recipe_id);
END;
--> statement-breakpoint
CREATE TRIGGER recipe_search_step_delete AFTER DELETE ON recipe_step BEGIN
	DELETE FROM recipe_search WHERE recipe_id = old.recipe_id;
	INSERT INTO recipe_search (recipe_id, title, description, tags, ingredients, steps)
	SELECT recipe_id, title, description, tags, ingredients, steps FROM recipe_search_doc
	WHERE recipe_id = old.recipe_id;
END;
--> statement-breakpoint
CREATE TRIGGER recipe_search_ingredient_rename AFTER UPDATE OF name ON ingredient
WHEN old.name IS NOT new.name BEGIN
	DELETE FROM recipe_search
	WHERE recipe_id IN (SELECT recipe_id FROM recipe_ingredient WHERE ingredient_id = new.id);
	INSERT INTO recipe_search (recipe_id, title, description, tags, ingredients, steps)
	SELECT recipe_id, title, description, tags, ingredients, steps FROM recipe_search_doc
	WHERE recipe_id IN (SELECT recipe_id FROM recipe_ingredient WHERE ingredient_id = new.id);
END;
