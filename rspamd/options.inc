dns {
  nameserver = ["127.0.0.1"];
  timeout = 2s;
}

redis {
  servers = "127.0.0.1:6379";
  timeout = 1s;
}
