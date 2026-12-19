-- Token bucket: holds up to ARGV[1] tokens and gets ARGV[2] back every second.
-- Takes one token and returns 0, or returns how many seconds until one is back.
-- Redis runs the whole script at once, so two app instances can't both take the last token.
local capacity = tonumber(ARGV[1])
local refill_per_second = tonumber(ARGV[2])
local time = redis.call('TIME')
local now = tonumber(time[1]) + tonumber(time[2]) / 1000000

local bucket = redis.call('HMGET', KEYS[1], 'tokens', 'updated_at')
local tokens = tonumber(bucket[1]) or capacity
local updated_at = tonumber(bucket[2]) or now
tokens = math.min(capacity, tokens + (now - updated_at) * refill_per_second)

local wait_seconds = 0
if tokens >= 1 then
    tokens = tokens - 1
else
    wait_seconds = math.ceil((1 - tokens) / refill_per_second)
end

redis.call('HSET', KEYS[1], 'tokens', tokens, 'updated_at', now)
redis.call('EXPIRE', KEYS[1], math.ceil(capacity / refill_per_second) + 1)
return wait_seconds
