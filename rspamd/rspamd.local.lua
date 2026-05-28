rspamd_config:add_post_filter(function(task)
    local symbols = task:get_symbols()
    local threshold = 6.0

    for _, s in ipairs(symbols) do
        if s.score and s.score >= threshold then
            task:set_pre_result('reject', 'Individual symbol penalty too high: ' .. s.name)
            return
        end
    end
end)
