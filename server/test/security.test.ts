import {afterEach, describe, expect, it, vi} from "vitest";
import type {IncomingMessage} from "node:http";
import type {AuthContext} from "colyseus";
import {clientAddress, limiter, validOrigin} from "../src/security";
import {authorizeSeat,issue} from "../src/access";

afterEach(()=>vi.unstubAllEnvs());

describe("Protection du serveur public",()=>{
  it("sépare les limites de chaque adresse et les renouvelle",()=>{
    const accept=limiter(2,1000);
    expect(accept("a",0)).toBe(true);
    expect(accept("a",500)).toBe(true);
    expect(accept("a",999)).toBe(false);
    expect(accept("b",999)).toBe(true);
    expect(accept("a",1000)).toBe(true);
  });

  it("ne lit l'adresse transmise que depuis le proxy local Freebox",()=>{
    const request=(remoteAddress:string)=>({
      socket:{remoteAddress}, headers:{"x-dysino-peer":"192.0.2.3","x-forwarded-for":"192.0.2.8"}
    } as unknown as IncomingMessage);
    vi.stubEnv("DYSINO_DIRECT","0");
    expect(clientAddress(request("127.0.0.1"))).toBe("127.0.0.1");
    vi.stubEnv("DYSINO_DIRECT","1");
    expect(clientAddress(request("127.0.0.1"))).toBe("192.0.2.3");
    expect(clientAddress(request("192.0.2.5"))).toBe("192.0.2.5");
  });

  it("ne permet que le site HTTPS en mode direct",()=>{
    vi.stubEnv("DYSINO_DIRECT","1");
    vi.stubEnv("DYSINO_ORIGIN","");
    expect(validOrigin("https://jeu.test","jeu.test")).toBe(true);
    expect(validOrigin("http://jeu.test","jeu.test")).toBe(false);
    expect(validOrigin("https://jeu.test.example","jeu.test")).toBe(false);
    expect(validOrigin("null","jeu.test")).toBe(false);
  });

  it("réserve une seule place dans la salle prévue",async()=>{
    const access=issue("a",{name:"test",wallet:"fixture"});
    const context=(room:string)=>({req:{url:"https://jeu.test/matchmake/joinById/"+room}} as AuthContext);
    expect(await authorizeSeat("",{},context("a"))).toBe(false);
    expect(await authorizeSeat("",access,context("b"))).toBe(false);
    expect(await authorizeSeat("",access,context("a"))).toBe(true);
    expect(await authorizeSeat("",access,context("a"))).toBe(false);
  });
});
